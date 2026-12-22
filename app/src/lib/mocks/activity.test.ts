import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `GET me/insights/activity` in the mock, after `get_my_activity` in the backend. The fixtures'
// matches are in 2026, so the clock is fixed near them. Made-up players and dates.

useMockApi();

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!.code;

let api: Api;

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

const activity = (query: { start_date?: string; end_date?: string } = {}) =>
	api.open.GET('/api/v1/me/insights/activity', { params: { query } });

beforeEach(async () => {
	// Only the date, so the requests' own timers run.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T09:00:00Z') });
	api = cookieJarApi();
	await api.initCsrf();
});

afterEach(() => vi.useRealTimers());

describe('GET me/insights/activity', () => {
	it('needs a signed-in account', async () => {
		expect((await activity()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it("covers 366 days up to today's latest date on Earth", async () => {
			expect((await activity()).data).toMatchObject({
				start_date: '2025-11-20',
				end_date: '2026-11-20'
			});
			vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
			expect((await activity()).data).toMatchObject({
				start_date: '2025-11-21',
				end_date: '2026-11-21'
			});
		});

		it('is never stored', async () => {
			expect((await activity()).response.headers.get('Cache-Control')).toContain('no-store');
		});

		it('lists the days with a confirmed match and no hold, oldest first', async () => {
			const { data } = await activity({ start_date: '2026-10-25', end_date: '2026-11-14' });
			// Not 30 Oct (voided), 1 and 7 Nov (on hold), 2, 3 and 4 Nov (disputed), 10, 12 and 14 Nov
			// (pending), nor 5 and 9 Nov (other players').
			expect(data?.days.map((day) => day.played_on)).toEqual([
				'2026-10-25',
				'2026-10-27',
				'2026-11-08'
			]);
		});

		it('counts singles and doubles of one day together', async () => {
			const range = { start_date: '2026-10-22', end_date: '2026-10-22' };
			const before = (await activity(range)).data?.days;
			expect(before).toEqual([{ played_on: '2026-10-22', matches_played: 1 }]);
			const doubles = mockStore.state.matches.find((m) => m.playedOn === '2026-10-20')!;
			doubles.playedOn = '2026-10-22';
			expect((await activity(range)).data?.days).toEqual([
				{ played_on: '2026-10-22', matches_played: 2 }
			]);
		});

		it('includes both ends of the range', async () => {
			const { data } = await activity({ start_date: '2026-10-25', end_date: '2026-10-27' });
			expect(data).toEqual({
				start_date: '2026-10-25',
				end_date: '2026-10-27',
				days: [
					{ played_on: '2026-10-25', matches_played: 1 },
					{ played_on: '2026-10-27', matches_played: 1 }
				]
			});
		});

		it('refuses an end before its start', async () => {
			const { error, response } = await activity({
				start_date: '2026-11-02',
				end_date: '2026-11-01'
			});
			expect(response.status).toBe(422);
			expect(error).toMatchObject({
				errors: [{ field: 'query.end_date', code: 'end_before_start' }]
			});
		});

		it('takes 366 days and refuses 367', async () => {
			const end_date = '2026-11-20';
			expect((await activity({ start_date: '2025-11-20', end_date })).response.status).toBe(200);
			const { error, response } = await activity({ start_date: '2025-11-19', end_date });
			expect(response.status).toBe(422);
			expect(error).toMatchObject({
				errors: [{ field: 'query.start_date', code: 'range_too_long' }]
			});
		});

		it('refuses a date it cannot read', async () => {
			const { error, response } = await activity({ start_date: 'soon' });
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.start_date' }] });
		});

		it('is empty for an account with no player', async () => {
			mockStore.playerByCode(tamsin)!.accountEmail = null;
			expect((await activity()).data?.days).toEqual([]);
		});
	});
});
