import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { ratingsAround } from './handlers/season-recap';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/recap/month` and `GET me/insights/recap/events/{code}` in the mock, after
// `get_my_month_recap` and `get_my_event_recap` in the backend (backend#832). Made-up players,
// matches, events and ratings.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, rosa] = ['tamsin', 'oren', 'bea', 'kit', 'rosa'].map(code);
const LEAGUE = 'E-SEED-0001';
const event = { code: LEAGUE, name: 'Larkspur Winter League', organizer: 'O-SEED-0001' };

let api: Api;

const month = (month = 9, year = 2026) =>
	api.open.GET('/api/v1/me/insights/recap/month', { params: { query: { year, month } } });
const eventRecap = (code = LEAGUE) =>
	api.open.GET('/api/v1/me/insights/recap/events/{code}', { params: { path: { code } } });

/** A confirmed doubles match of Tamsin and Oren against Bea and Kit, one per call. */
let made = 0;
function match(more: Partial<MockMatch> = {}, games: [number, number][] = [[11, 5]]): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		event: undefined,
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-09-15',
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

it('needs a signed-in account for both', async () => {
	expect((await month()).response.status).toBe(401);
	expect((await eventRecap()).response.status).toBe(401);
});

describe('signed in as Tamsin', () => {
	beforeEach(async () => {
		const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		expect(result.response.status).toBe(200);
	});

	it('stores neither answer', async () => {
		for (const { response } of [await month(), await eventRecap()]) {
			expect(response.status).toBe(200);
			expect(response.headers.get('Cache-Control')).toContain('no-store');
		}
	});

	describe('GET me/insights/recap/month', () => {
		it.each([
			['', ['query.year', 'missing'], ['query.month', 'missing']],
			['?year=2026', ['query.month', 'missing']],
			['?month=9', ['query.year', 'missing']],
			['?year=2026&month=sep', ['query.month', 'int_parsing']],
			['?year=2026&month=0', ['query.month', 'greater_than_equal']],
			['?year=2026&month=13', ['query.month', 'less_than_equal']],
			['?year=0&month=9', ['query.year', 'greater_than_equal']],
			['?year=10000&month=9', ['query.year', 'less_than_equal']]
		])('refuses the query "%s"', async (query, ...issues) => {
			const { error, response } = await api.open.GET(
				`/api/v1/me/insights/recap/month${query}` as '/api/v1/me/insights/recap/month',
				{ params: {} as never }
			);
			expect(response.status).toBe(422);
			expect((error as { errors: unknown[] }).errors).toEqual(
				issues.map(([field, code]) => expect.objectContaining({ field, code }))
			);
		});

		it.each([
			[1, 1],
			[9999, 12]
		])('answers for %i-%i', async (year, number) => {
			expect((await month(number, year)).data).toMatchObject({
				year,
				month: number,
				state: 'empty'
			});
		});

		it('counts her own confirmed matches with no hold, of the month, in both formats', async () => {
			only(
				match({ playedOn: '2026-08-31' }),
				match({ playedOn: '2026-09-01' }),
				match({ playedOn: '2026-09-30' }),
				match({ playedOn: '2026-10-01' }),
				match({ playedOn: '2025-09-15' }),
				match({ status: 'pending' }),
				match({ status: 'disputed' }),
				match({ status: 'voided' }),
				match({ hold: { vouched: [], otherVouched: false } }),
				match({ teamA: [rosa, oren] })
			);
			expect((await month()).data).toEqual({
				year: 2026,
				month: 9,
				state: 'sparse',
				minimum: 3,
				needed: 1,
				matches_played: 2,
				days_played: 2,
				best_win_streak: 2,
				close_games: { won: 0, lost: 0 },
				partner: { matches_together: 2, doubles_matches: 2 },
				ratings: []
			});
		});

		it('is ready from 3 matches, with the ratings around the month', async () => {
			// Two more of hers beside her one counted match of November. Her fixture ratings are all
			// from November, so the first one there is the first of the month.
			const more = [match({ playedOn: '2026-11-02' }), match({ playedOn: '2026-11-03' })];
			mockStore.state.matches.push(...more);
			const { data } = await month(11);
			expect(data).toMatchObject({ state: 'ready', needed: 0, matches_played: 3 });
			expect(data!.ratings).toEqual([
				{
					rating_format: 'doubles',
					first_rated: true,
					before: expect.objectContaining({ rating: 3.3, reliability_level: 'building' }),
					after: expect.objectContaining({ rating: 3.41, reliability_level: 'reliable' })
				}
			]);
		});

		it('sends an empty month with nothing in it', async () => {
			expect((await month(1, 2025)).data).toEqual({
				year: 2025,
				month: 1,
				state: 'empty',
				minimum: 3,
				needed: 3,
				matches_played: 0,
				days_played: 0,
				best_win_streak: 0,
				close_games: { won: 0, lost: 0 },
				partner: null,
				ratings: []
			});
		});
	});

	describe('GET me/insights/recap/events/{code}', () => {
		it('counts her matches that name the event, whatever their dates, with no rating', async () => {
			only(
				match({ event, playedOn: '2025-12-31' }, [[11, 9]]),
				match({ event, playedOn: '2026-01-01' }, [[9, 11]]),
				match({ event, status: 'pending' }),
				match({ event, hold: { vouched: [], otherVouched: false } }),
				match({ event, teamA: [rosa, oren] }),
				match({ event: { ...event, code: 'E-SEED-0002' } }),
				match()
			);
			expect((await eventRecap()).data).toEqual({
				event: { code: LEAGUE, name: 'Larkspur Winter League' },
				state: 'ready',
				minimum: 2,
				needed: 0,
				matches_played: 2,
				days_played: 2,
				best_win_streak: 1,
				close_games: { won: 1, lost: 1 },
				partner: { matches_together: 2, doubles_matches: 2 }
			});
		});

		it('is sparse with 1 match, and takes the code in any case and without hyphens', async () => {
			only(match({ event }));
			for (const typed of [LEAGUE, 'e-seed-0001', 'ESEED0001']) {
				expect((await eventRecap(typed)).data).toMatchObject({
					event: { code: LEAGUE },
					state: 'sparse',
					needed: 1,
					matches_played: 1
				});
			}
		});

		it('gives the same 404 for no such event, no code and an event with none of hers', async () => {
			only(match({ event, status: 'pending' }), match());
			const answers = [];
			for (const asked of [LEAGUE, 'E-NONE-0000', 'nothing']) {
				const { error, response } = await eventRecap(asked);
				expect(response.status).toBe(404);
				answers.push(error);
			}
			expect(answers[1]).toEqual(answers[0]);
			expect(answers[2]).toEqual(answers[0]);
		});
	});
});

describe('ratingsAround a month', () => {
	const row = (rating: number, recorded_at: string) =>
		({
			rating_format: 'doubles',
			kind: 'replay',
			rating,
			recorded_at: `${recorded_at}T09:00:00Z`,
			match: null
		}) as Parameters<typeof ratingsAround>[0][number];

	it('gives the newest rating of the month and the newest before it', () => {
		const rows = [
			row(3.9, '2026-10-01'),
			row(3.6, '2026-09-30'),
			row(3.5, '2026-09-01'),
			row(3.4, '2026-08-31'),
			row(3.3, '2025-09-15')
		];
		const ratings = ratingsAround(rows, '2026-09', []);
		expect(ratings).toMatchObject([
			{ first_rated: false, before: { rating: 3.4 }, after: { rating: 3.6 } }
		]);
	});
});
