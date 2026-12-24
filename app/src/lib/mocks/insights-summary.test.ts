import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/summary` in the mock, after `get_my_insights` in the backend. Made-up players
// and matches.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, rosa] = ['tamsin', 'oren', 'bea', 'kit', 'rosa'].map(code);

let api: Api;

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

const summary = (format: 'singles' | 'doubles' = 'doubles') =>
	api.open.GET('/api/v1/me/insights/summary', { params: { query: { format } } });

/** A confirmed doubles match of Tamsin and Oren against Bea and Kit, one per call. */
let made = 0;
function match(games: [number, number][], more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	const base = mockStore.state.matches[0];
	return {
		...structuredClone(base),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-11-01',
		teamA: [tamsin, oren],
		teamB: [bea, kit],
		games: games.map(([a, b]) => ({ a, b })),
		seq: made,
		...more
	};
}

/** Puts only these matches in the store. They are built first, from the fixtures' own shape. */
const only = (...matches: MockMatch[]) => void (mockStore.state.matches = matches);

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

describe('GET me/insights/summary', () => {
	it('needs a signed-in account', async () => {
		expect((await summary()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(() => signIn(VERIFIED_EMAIL));

		it('is never stored', async () => {
			expect((await summary()).response.headers.get('Cache-Control')).toContain('no-store');
		});

		it.each([
			['', 'missing'],
			['?format=mixed_doubles', 'invalid_choice']
		])('refuses the query "%s"', async (query, issue) => {
			const { error, response } = await api.open.GET(
				`/api/v1/me/insights/summary${query}` as '/api/v1/me/insights/summary',
				{ params: {} as never }
			);
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.format', code: issue }] });
		});

		it('lists her own confirmed matches with no hold in the format, in the order played', async () => {
			only(
				match([[11, 5]], { code: 'late', playedOn: '2026-11-08', seq: 1 }),
				match([[11, 6]], { code: 'second', seq: 9 }),
				match([[11, 7]], { code: 'first', seq: 2 }),
				match([[11, 8]], { code: 'pending', status: 'pending' }),
				match([[11, 8]], { code: 'voided', status: 'voided' }),
				match([[11, 8]], { code: 'held', hold: { vouched: [], otherVouched: false } }),
				match([[11, 8]], { code: 'others', teamA: [rosa, oren] }),
				match([[11, 9]], { code: 'singles', format: 'singles', teamA: [tamsin], teamB: [bea] })
			);
			const { data } = await summary();
			expect(data?.format).toBe('doubles');
			expect(data?.matches.map((one) => one.code)).toEqual(['first', 'second', 'late']);
			expect((await summary('singles')).data?.matches.map((one) => one.code)).toEqual(['singles']);
		});

		it('gives points and results from her side, on either team', async () => {
			only(
				match([
					[11, 7],
					[9, 11],
					[11, 4]
				]),
				match([[11, 4]], { teamA: [bea, kit], teamB: [oren, tamsin] }),
				match([
					[11, 9],
					[9, 11]
				])
			);
			const { data } = await summary();
			expect(
				data?.matches.map(({ result, points_won, points_lost }) => [
					result,
					points_won,
					points_lost
				])
			).toEqual([
				['win', 31, 22],
				['loss', 4, 11],
				['neither', 20, 20]
			]);
			expect(data?.points).toEqual({
				state: 'sparse',
				minimum: 5,
				needed: 2,
				won: 55,
				lost: 53,
				share: null
			});
		});

		it('counts games won by 1 or 2 points as close, and gives a share from 5 on', async () => {
			const four = match([
				[11, 9],
				[10, 11],
				[21, 20],
				[12, 10],
				[11, 8]
			]);
			only(four);
			expect((await summary()).data?.close_games).toEqual({
				state: 'sparse',
				minimum: 5,
				needed: 1,
				won: 3,
				lost: 1,
				share: null
			});
			only(four, match([[13, 11]], { teamA: [bea, kit], teamB: [oren, tamsin] }));
			expect((await summary()).data?.close_games).toEqual({
				state: 'ready',
				minimum: 5,
				needed: 0,
				won: 3,
				lost: 2,
				share: 0.6
			});
		});

		it('counts a match won after losing game 1 as a comeback, in a best of 3 or 5 only', async () => {
			const best3 = { bestOf: 3 } as const;
			const [won, lost]: [number, number][] = [
				[11, 5],
				[5, 11]
			];
			const level: [number, number] = [11, 11];
			const mine = [
				match([lost, won, won], best3),
				match([lost, lost], best3),
				match([lost, won, lost, won, won], { bestOf: 5 }),
				// Neither counts: game 1 won, or level.
				match([won, lost, won], best3),
				match([level, won, won], best3),
				// A best of 1 never does.
				match([lost], { bestOf: 1 })
			];
			only(...mine);
			expect((await summary()).data?.comebacks).toEqual({
				state: 'sparse',
				minimum: 5,
				needed: 2,
				won: 2,
				matches_count: 3,
				share: null
			});
			// From her side on the other team: game 1 lost there, and the match too.
			const away: Partial<MockMatch> = { ...best3, teamA: [bea, kit], teamB: [oren, tamsin] };
			only(...mine, match([won, won], away), match([won, lost, won], away));
			expect((await summary()).data?.comebacks).toEqual({
				state: 'ready',
				minimum: 5,
				needed: 0,
				won: 2,
				matches_count: 5,
				share: 0.4
			});
		});

		it('counts the last game a match can have as deciding, when the games were level', async () => {
			const [won, lost]: [number, number][] = [
				[11, 5],
				[5, 11]
			];
			const level: [number, number] = [11, 11];
			const mine = [
				match([won, lost, won], { bestOf: 3 }),
				match([lost, won, lost], { bestOf: 3 }),
				match([won, lost, won, lost, won], { bestOf: 5 }),
				// None of these has one: over in 2, level in game 3, not level before it, best of 1, and
				// game 3 of a best of 5.
				match([won, won], { bestOf: 3 }),
				match([won, lost, level], { bestOf: 3 }),
				match([won, won, won], { bestOf: 3 }),
				match([won], { bestOf: 1 }),
				match([won, lost, won], { bestOf: 5 })
			];
			only(...mine);
			expect((await summary()).data?.deciding_games).toEqual({
				state: 'sparse',
				minimum: 5,
				needed: 2,
				won: 2,
				lost: 1,
				share: null
			});
			const away: Partial<MockMatch> = { bestOf: 3, teamA: [bea, kit], teamB: [oren, tamsin] };
			only(...mine, match([won, lost, won], away), match([won, lost, lost], away));
			expect((await summary()).data?.deciding_games).toMatchObject({
				state: 'ready',
				won: 3,
				lost: 2,
				share: 0.6
			});
		});

		it('gives a share of points from 5 matches on, and none with no point played', async () => {
			only(...Array.from({ length: 5 }, () => match([[11, 9]])));
			expect((await summary()).data?.points).toMatchObject({
				state: 'ready',
				needed: 0,
				won: 55,
				lost: 45,
				share: 0.55
			});
			only(...Array.from({ length: 5 }, () => match([])));
			expect((await summary()).data?.points).toMatchObject({ state: 'ready', share: null });
		});

		it('gives the newest run and the longest run of wins', async () => {
			const win = () => match([[11, 5]]);
			const loss = () => match([[5, 11]]);
			only(win(), win(), win(), loss(), win(), loss(), loss());
			expect((await summary()).data?.streaks).toEqual({
				state: 'ready',
				minimum: 3,
				needed: 0,
				current_result: 'loss',
				current_length: 2,
				best_win: 3
			});
			// A match that is neither ends a run and starts none.
			only(win(), match([]));
			expect((await summary()).data?.streaks).toMatchObject({
				state: 'sparse',
				needed: 1,
				current_result: null,
				current_length: 0,
				best_win: 1
			});
		});

		it('counts different partners and opponents, with no partners for singles', async () => {
			only(
				match([[11, 5]]),
				match([[11, 5]], { teamB: [bea, rosa] }),
				match([[11, 5]], { teamA: [bea, kit], teamB: [tamsin, rosa] }),
				match([[11, 5]], { format: 'singles', teamA: [tamsin], teamB: [bea] })
			);
			expect((await summary()).data?.variety).toEqual({
				state: 'ready',
				minimum: 3,
				needed: 0,
				partners: 2,
				opponents: 3
			});
			expect((await summary('singles')).data?.variety).toEqual({
				state: 'sparse',
				minimum: 3,
				needed: 2,
				partners: null,
				opponents: 1
			});
		});

		it('has every part empty for an account with no player', async () => {
			mockStore.playerByCode(tamsin)!.accountEmail = null;
			expect((await summary()).data).toEqual({
				format: 'doubles',
				matches: [],
				close_games: { state: 'empty', minimum: 5, needed: 5, won: 0, lost: 0, share: null },
				comebacks: {
					state: 'empty',
					minimum: 5,
					needed: 5,
					won: 0,
					matches_count: 0,
					share: null
				},
				deciding_games: { state: 'empty', minimum: 5, needed: 5, won: 0, lost: 0, share: null },
				points: { state: 'empty', minimum: 5, needed: 5, won: 0, lost: 0, share: null },
				streaks: {
					state: 'empty',
					minimum: 3,
					needed: 3,
					current_result: null,
					current_length: 0,
					best_win: 0
				},
				variety: { state: 'empty', minimum: 3, needed: 3, partners: 0, opponents: 0 }
			});
		});
	});
});
