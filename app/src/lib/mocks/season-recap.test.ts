import { beforeEach, describe, expect, it } from 'vitest';
import type { components } from '../api/generated/open';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { yearRatings } from './handlers/season-recap';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/recap` in the mock, after `get_my_season_recap` in the backend. Made-up players,
// matches and ratings.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, rosa] = ['tamsin', 'oren', 'bea', 'kit', 'rosa'].map(code);

let api: Api;

const recap = (year = 2026) =>
	api.open.GET('/api/v1/me/insights/recap', { params: { query: { year } } });

/** A confirmed doubles match of Tamsin and Oren against Bea and Kit, one per call. */
let made = 0;
function match(games: [number, number][], more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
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
const WIN: [number, number][] = [[11, 5]];
const LOSS: [number, number][] = [[5, 11]];

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

describe('GET me/insights/recap', () => {
	it('needs a signed-in account', async () => {
		expect((await recap()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(async () => {
			const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
				params: allauthParams,
				body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
			});
			expect(result.response.status).toBe(200);
		});

		it('is never stored', async () => {
			expect((await recap()).response.headers.get('Cache-Control')).toContain('no-store');
		});

		it.each([
			['', 'missing'],
			['?year=', 'int_parsing'],
			['?year=soon', 'int_parsing'],
			['?year=0', 'greater_than_equal'],
			['?year=10000', 'less_than_equal']
		])('refuses the query "%s"', async (query, issue) => {
			const { error, response } = await api.open.GET(
				`/api/v1/me/insights/recap${query}` as '/api/v1/me/insights/recap',
				{ params: {} as never }
			);
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.year', code: issue }] });
		});

		it.each([1, 9999])('answers for the year %i', async (year) => {
			expect((await recap(year)).data).toMatchObject({ year, state: 'empty' });
		});

		it('counts her own confirmed matches with no hold, of the year, in both formats', async () => {
			only(
				match(WIN, { playedOn: '2025-12-31' }),
				match(WIN, { playedOn: '2026-01-01' }),
				match(WIN, { playedOn: '2026-12-31' }),
				match(WIN, { playedOn: '2027-01-01' }),
				match(WIN, { status: 'pending' }),
				match(WIN, { status: 'disputed' }),
				match(WIN, { status: 'voided' }),
				match(WIN, { hold: { vouched: [], otherVouched: false } }),
				match(WIN, { teamA: [rosa, oren] }),
				match(WIN, { format: 'singles', teamA: [bea], teamB: [tamsin] })
			);
			expect((await recap()).data).toEqual({
				year: 2026,
				state: 'sparse',
				minimum: 5,
				needed: 2,
				matches_played: 3,
				days_played: 3,
				// The singles match between the two wins is a loss.
				best_win_streak: 1,
				close_games: { won: 0, lost: 0 },
				partner: { matches_together: 2, doubles_matches: 2 },
				ratings: []
			});
		});

		it('counts the best run in the order played, and close games by 1 or 2 points', async () => {
			only(
				match(WIN, { playedOn: '2026-03-04' }),
				match([[9, 11]], { playedOn: '2026-03-03' }),
				match([[11, 9]], { playedOn: '2026-03-02' }),
				match([[15, 14]], { playedOn: '2026-03-01' }),
				match([[11, 8]], { playedOn: '2026-03-01' })
			);
			expect((await recap()).data).toMatchObject({
				state: 'ready',
				needed: 0,
				days_played: 4,
				best_win_streak: 3,
				close_games: { won: 2, lost: 1 }
			});
		});

		it('counts the matches with the partner she played most with, and names nobody', async () => {
			only(
				match(WIN, { teamA: [tamsin, rosa] }),
				match(LOSS),
				match(LOSS, { teamA: [bea, kit], teamB: [oren, tamsin] }),
				match(WIN, { format: 'singles', teamA: [tamsin], teamB: [oren] })
			);
			const { data } = await recap();
			expect(data?.partner).toEqual({ matches_together: 2, doubles_matches: 3 });
			expect(JSON.stringify(data)).not.toMatch(/P-|Oren/);
		});

		it('has no partner with singles only', async () => {
			only(match(WIN, { format: 'singles', teamA: [tamsin], teamB: [oren] }));
			expect((await recap()).data?.partner).toBeNull();
		});

		it('sends her fixture ratings of 2026, without the singles rating a recount removed', async () => {
			const { data } = await recap();
			expect(data?.state).toBe('ready');
			expect(data?.ratings).toEqual([
				{
					rating_format: 'doubles',
					first_rated: true,
					before: expect.objectContaining({ rating: 3.3, reliability_level: 'building' }),
					after: expect.objectContaining({
						rating: 3.41,
						reliability_level: 'reliable',
						demonstration: true,
						recorded_at: '2026-11-17T21:00:00Z'
					})
				}
			]);
			// A stored rating, not a history row: no match, no change and no format of its own.
			expect(Object.keys(data!.ratings[0].after)).not.toContain('delta');
			expect(Object.keys(data!.ratings[0].after)).not.toContain('match');
		});

		it('sends an empty year with nothing in it', async () => {
			expect((await recap(2025)).data).toEqual({
				year: 2025,
				state: 'empty',
				minimum: 5,
				needed: 5,
				matches_played: 0,
				days_played: 0,
				best_win_streak: 0,
				close_games: { won: 0, lost: 0 },
				partner: null,
				ratings: []
			});
		});
	});
});

type Row = components['schemas']['RatingHistoryItemOut'];

describe('yearRatings', () => {
	const row = (rating: number, recorded_at: string, more: Partial<Row> = {}): Row => ({
		rating_format: 'doubles',
		kind: 'replay',
		rating,
		reliability: 40,
		reliability_level: 'building',
		official: true,
		provisional: false,
		established: false,
		spec_version: '1.0.0rc1',
		demonstration: true,
		recorded_at: `${recorded_at}T09:00:00Z`,
		match: null,
		delta: null,
		...more
	});
	const counted = [{ code: 'M-A', format: 'doubles', playedOn: '2025-06-01' }];
	/** `[format, first_rated, before, after]` for 2026. Rows are newest first, as in the history. */
	const of = (rows: Row[], matches = counted) =>
		yearRatings(rows, 2026, matches).map((one) => [
			one.rating_format,
			one.first_rated,
			one.before?.rating ?? null,
			one.after.rating
		]);

	it('gives the newest rating of the year and the newest before it', () => {
		expect(
			of([
				row(3.9, '2027-01-02'),
				row(3.6, '2026-12-01'),
				row(3.5, '2026-02-01'),
				row(3.4, '2025-12-31'),
				row(3.3, '2025-01-01')
			])
		).toEqual([['doubles', false, 3.4, 3.6]]);
	});

	it('gives the first rating of the year for a player first rated in it', () => {
		expect(of([row(3.6, '2026-12-01'), row(3.5, '2026-02-01')])).toEqual([
			['doubles', true, 3.5, 3.6]
		]);
	});

	it('has no rating before when the first and the newest are the same one', () => {
		expect(of([row(3.6, '2026-12-01')])).toEqual([['doubles', true, null, 3.6]]);
	});

	it('leaves out a format with no rating in the year, or whose newest was removed', () => {
		expect(of([row(3.4, '2025-12-31')])).toEqual([]);
		expect(of([row(3.6, '2026-12-01', { kind: 'removed' }), row(3.5, '2026-02-01')])).toEqual([]);
	});

	it('starts from the first of the year after a removal before it', () => {
		expect(
			of([
				row(3.6, '2026-12-01'),
				row(3.5, '2026-02-01'),
				row(3.4, '2025-12-31', { kind: 'removed' })
			])
		).toEqual([['doubles', true, 3.5, 3.6]]);
	});

	it('leaves a format out when the newest rests on a match that no longer counts', () => {
		const live = { kind: 'live_update', match: 'M-GONE' } as const;
		expect(of([row(3.6, '2026-12-01', live), row(3.5, '2026-02-01')])).toEqual([]);
		expect(of([row(3.6, '2026-12-01', { ...live, match: 'M-A' }), row(3.5, '2026-02-01')])).toEqual(
			[['doubles', true, 3.5, 3.6]]
		);
	});

	it('leaves a format out when only the rating before the year rests on a gone match', () => {
		const rows = [
			row(3.6, '2026-12-01'),
			row(3.5, '2026-02-01'),
			row(3.4, '2025-12-31', { kind: 'live_update', match: 'M-GONE' })
		];
		expect(of(rows)).toEqual([]);
		// With no counted match left from before the year, she was first rated in it.
		expect(of(rows, [])).toEqual([['doubles', true, 3.5, 3.6]]);
	});

	it('sends singles before doubles, and no other format', () => {
		expect(
			of([
				row(3.6, '2026-12-01'),
				row(3.1, '2026-12-01', { rating_format: 'mixed_doubles' }),
				row(2.9, '2026-12-01', { rating_format: 'singles' })
			]).map(([format]) => format)
		).toEqual(['singles', 'doubles']);
	});
});
