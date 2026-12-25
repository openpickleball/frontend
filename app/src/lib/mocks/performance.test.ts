import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MATCHES, MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET players/{code}/stats/performance` in the mock, after `get_player_performance` in the
// backend. The fixtures' matches are in 2026, so the clock is fixed near them. Made-up players,
// matches and expected shares.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, saul] = ['tamsin', 'oren', 'bea', 'kit', 'saul'].map(code);

let api: Api;

type Query = { format: 'singles' | 'doubles'; start_date?: string; end_date?: string };
const performance = (query: Query = { format: 'doubles' }, player = tamsin) =>
	api.open.GET('/api/v1/players/{code}/stats/performance', {
		params: { path: { code: player }, query }
	});

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

/** A confirmed doubles match of Tamsin and Oren against Bea and Kit, one per call. */
let made = 0;
function match(more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-01',
		teamA: [tamsin, oren],
		teamB: [bea, kit],
		games: [
			{ a: 11, b: 9 },
			{ a: 8, b: 11 },
			{ a: 11, b: 0 }
		],
		seq: made,
		expectedShare: 0.5,
		...more
	};
}

/** Puts only these matches in the store. They are built first, from the fixtures' own shape. */
const only = (...matches: MockMatch[]) => void (mockStore.state.matches = matches);

beforeEach(async () => {
	// Only the date, so the requests' own timers run.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T09:00:00Z') });
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

afterEach(() => vi.useRealTimers());

describe('GET players/{code}/stats/performance', () => {
	it('needs a signed-in account', async () => {
		expect((await performance()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it('answers for her own code only, and is never stored', async () => {
			const own = await performance();
			expect(own.response.status).toBe(200);
			expect(own.response.headers.get('Cache-Control')).toContain('no-store');
			for (const other of [oren, 'P-0000-0000', 'nonsense']) {
				expect((await performance({ format: 'doubles' }, other)).response.status).toBe(404);
			}
		});

		it('refuses a wrong format and a wrong range', async () => {
			const codes = async (query: Query) => {
				const { error, response } = await performance(query);
				expect(response.status).toBe(422);
				return (error as { errors: { field: string; code: string }[] }).errors.map(
					({ field, code }) => `${field} ${code}`
				);
			};
			expect(await codes({ format: 'mixed_doubles' as 'doubles' })).toEqual([
				'query.format invalid_choice'
			]);
			expect(await codes({} as Query)).toEqual(['query.format missing']);
			expect(
				await codes({ format: 'doubles', start_date: '2026-11-02', end_date: '2026-11-01' })
			).toEqual(['query.end_date end_before_start']);
			expect(
				await codes({ format: 'doubles', start_date: '2025-11-19', end_date: '2026-11-20' })
			).toEqual(['query.start_date range_too_long']);
		});

		it('lists her matches that count in the format and the last 366 days, oldest first', async () => {
			only(
				match({ code: 'late', playedOn: '2026-11-08', seq: 1 }),
				match({ code: 'second', seq: 9 }),
				match({ code: 'first', seq: 2 }),
				match({ code: 'edge', playedOn: '2025-11-20' }),
				match({ code: 'old', playedOn: '2025-11-19' }),
				match({ code: 'pending', status: 'pending' }),
				match({ code: 'held', hold: { vouched: [], otherVouched: false } }),
				match({ code: 'others', teamA: [kit, oren], teamB: [bea, saul] }),
				match({ code: 'singles', format: 'singles', teamA: [tamsin], teamB: [bea] })
			);
			const { data } = await performance();
			expect(data).toMatchObject({
				code: tamsin,
				format: 'doubles',
				start_date: '2025-11-20',
				end_date: '2026-11-20',
				demonstration: true,
				matches_compared: 4,
				matches_left_out: 0
			});
			expect(data?.matches.map((one) => one.code)).toEqual(['edge', 'first', 'second', 'late']);
			const singles = await performance({ format: 'singles' });
			expect(singles.data?.matches.map((one) => one.code)).toEqual(['singles']);
		});

		it("gives both shares from her team's side, and their difference", async () => {
			only(
				match({ expectedShare: 0.55 }),
				match({ teamA: [bea, kit], teamB: [oren, tamsin], expectedShare: 0.45 })
			);
			const { data } = await performance();
			const near = (value: number) => expect.closeTo(value, 6);
			expect(data?.matches).toMatchObject([
				{ expected_share: 0.55, actual_share: near(0.6), difference: near(0.05) },
				{ expected_share: 0.45, actual_share: near(0.4), difference: near(-0.05) }
			]);
		});

		it('only counts a match with no expected share, and one with an inactive player', async () => {
			only(match(), match({ expectedShare: undefined }), match({ teamB: [bea, saul] }));
			const { data } = await performance();
			expect(data?.matches.map((one) => one.code)).toEqual(['M-TEST-1']);
			expect(data).toMatchObject({ matches_compared: 1, matches_left_out: 2 });
		});

		it('gives an average from 5 matches on', async () => {
			only(match(), match(), match(), match());
			expect((await performance()).data).toMatchObject({
				minimum: 5,
				needed: 1,
				average_difference: null
			});
			mockStore.state.matches.push(match({ expectedShare: 0.6 }));
			const { data } = await performance();
			expect(data).toMatchObject({ minimum: 5, needed: 0 });
			expect(data?.average_difference).toBeCloseTo(0.08, 6);
		});

		it('has enough to compare in the fixtures, with some left out in Doubles', async () => {
			expect((await performance()).data).toMatchObject({
				matches_compared: 7,
				matches_left_out: 2,
				needed: 0
			});
			expect((await performance({ format: 'singles' })).data).toMatchObject({
				matches_compared: 8,
				matches_left_out: 0,
				needed: 0
			});
		});
	});
});

it('the made-up expected shares agree with the made-up rating changes', () => {
	const both = MATCHES.filter(
		(one) => one.expectedShare !== undefined && one.ratingDelta !== undefined
	);
	expect(both.length).toBeGreaterThan(1);
	for (const one of both) {
		const onA = one.teamA.includes('tamsin');
		const own = one.games.reduce((sum, [a, b]) => sum + (onA ? a : b), 0);
		const all = one.games.reduce((sum, [a, b]) => sum + a + b, 0);
		expect(Math.sign(own / all - one.expectedShare!), one.random).toBe(Math.sign(one.ratingDelta!));
	}
});
