/**
 * The mock fell short of the backend in two ways. A recorded row did not lock the
 * Event's name and dates (the backend answers 409 once a match names the Event), and the 202
 * already held processed rows, where the backend answers 202 pending with none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams } from '../api';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE, PLAYERS } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
// Days after the Event, so its results are still in time.
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const EVENT = 'E-SEED-0002';
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b, c, d] = PLAYERS;
const row = (x: typeof a, y: typeof a, date: string) =>
	`S,RALLY,,${date},${x.displayName},${x.code},,,${y.displayName},${y.code},,,11,7,,,,,,,,`;

async function signIn() {
	mockStore.logout();
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: MANAGER_EMAIL, password: MOCK_PASSWORD }
	});
	await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params: allauthParams,
		body: { code: MOCK_TOTP_CODE }
	});
	return api;
}

async function upload(api: Awaited<ReturnType<typeof signIn>>, text: string) {
	const form = new FormData();
	form.set('file', new Blob([text]), 'results.csv');
	return api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: EVENT } },
		body: {} as never,
		bodySerializer: () => form
	});
}

describe('the mock results upload, as the backend answers', () => {
	it('answers 202 pending, with no row processed yet', async () => {
		const api = await signIn();
		const text = [
			HEADER,
			row(a, b, '2026-10-10'),
			row(c, d, '2026-10-10'),
			row(a, c, '2026-10-11'),
			row(b, d, '2026-10-11')
		].join('\n');
		const { data, response } = await upload(api, text);
		expect(response.status).toBe(202);
		expect(data).toMatchObject({
			status: 'pending',
			rows: [],
			recorded: 0,
			duplicates: 0,
			failed: 0
		});
	});

	it("locks the Event's name and dates once an upload recorded a match", async () => {
		const api = await signIn();
		await upload(api, [HEADER, row(a, b, '2026-10-10')].join('\n'));
		const { response } = await api.open.PATCH('/api/v1/organizer/events/{code}', {
			params: { path: { code: EVENT } },
			body: { name: 'Made-up Renamed Classic' }
		});
		expect(response.status).toBe(409);
	});

	it('leaves the name open to change when no row was recorded', async () => {
		const api = await signIn();
		await upload(api, [HEADER, row(a, b, '10/10/2026')].join('\n'));
		const { response } = await api.open.PATCH('/api/v1/organizer/events/{code}', {
			params: { path: { code: EVENT } },
			body: { name: 'Made-up Renamed Classic' }
		});
		expect(response.status).toBe(200);
	});
});
