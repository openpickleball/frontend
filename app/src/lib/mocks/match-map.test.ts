import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/match-map` in the mock, after `get_my_match_map` in the backend (backend#851).
// Made-up players, matches and ratings.

useMockApi();

const player = (key: string) => PLAYERS.find((p) => p.key === key)!;
const [tamsin, oren, bea, kit, saul] = ['tamsin', 'oren', 'bea', 'kit', 'saul'].map(
	(key) => player(key).code
);

let api: Api;

type Format = 'singles' | 'doubles';
const ask = (query: object) =>
	api.open.GET('/api/v1/me/insights/match-map', { params: { query: query as { format: Format } } });
const map = (format: Format = 'doubles') => ask({ format });

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

/** A counted doubles match that Tamsin and Oren won against Bea and Kit, all on one day. */
let made = 0;
function match(more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'doubles',
		playedOn: '2026-10-08',
		teamA: [tamsin, oren],
		teamB: [bea, kit],
		games: [{ a: 11, b: 9 }],
		seq: made,
		prediction: { winChance: 0.5, ownRating: 3.5, opponentRating: 3.41 },
		...more
	};
}

/** Puts only these matches in the store. They are built first, from the fixtures' own shape. */
const only = (...matches: MockMatch[]) => void (mockStore.state.matches = matches);
const times = (count: number, more: Partial<MockMatch> = {}) =>
	Array.from({ length: count }, () => match(more));

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

it('needs a signed-in account', async () => {
	expect((await map()).response.status).toBe(401);
});

describe('signed in as Tamsin', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('is never stored, and refuses a wrong or missing format', async () => {
		expect((await map()).response.headers.get('Cache-Control')).toContain('no-store');
		for (const [query, code] of [
			[{ format: 'mixed_doubles' }, 'invalid_choice'],
			[{}, 'missing']
		] as const) {
			const { error, response } = await ask(query);
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.format', code }] });
		}
	});

	it('lists her matches that count in the format, oldest first, each with its result', async () => {
		only(
			match({ code: 'newest', playedOn: '2026-10-20' }),
			match({ code: 'lost', games: [{ a: 9, b: 11 }] }),
			match({
				code: 'tied',
				games: [
					{ a: 9, b: 11 },
					{ a: 11, b: 9 }
				]
			}),
			match({ code: 'won' }),
			match({ code: 'oldest', playedOn: '2026-09-01' }),
			match({ status: 'pending' }),
			match({ hold: { vouched: [], otherVouched: false } }),
			match({ teamA: [oren, kit], teamB: [bea, saul] }),
			match({ format: 'singles', teamA: [tamsin], teamB: [bea] })
		);
		const { data } = await map();
		expect(data).toMatchObject({
			format: 'doubles',
			state: 'ready',
			minimum: 5,
			needed: 0,
			matches_compared: 5,
			matches_left_out: 0,
			older_matches_count: 0,
			demonstration: true
		});
		expect(data!.matches.map((one) => [one.code, one.result])).toEqual([
			['oldest', 'win'],
			['lost', 'loss'],
			['tied', 'neither'],
			['won', 'win'],
			['newest', 'win']
		]);
		expect(data!.matches[0]).toEqual({
			code: 'oldest',
			played_on: '2026-09-01',
			result: 'win',
			opponent_rating: 3.41,
			opponent_reliability: 64,
			provisional: false
		});
	});

	it('lists none under 5, and only counts a match with no values or an inactive player', async () => {
		// Saul's account is inactive in the fixtures.
		only(...times(4), match({ prediction: undefined }), match({ teamB: [bea, saul] }));
		expect((await map()).data).toMatchObject({
			state: 'sparse',
			needed: 1,
			matches_compared: 4,
			matches_left_out: 2,
			older_matches_count: 0,
			matches: []
		});
	});

	it('lists the newest 200 and counts the older ones', async () => {
		only(...times(203));
		const { data } = await map();
		expect(data).toMatchObject({ matches_compared: 203, older_matches_count: 3 });
		expect(data!.matches).toHaveLength(200);
		expect(data!.matches[0].code).toBe('M-TEST-4');
	});

	it('is ready in both formats of the fixtures', async () => {
		expect((await map()).data).toMatchObject({ matches_compared: 7, matches_left_out: 2 });
		expect((await map('singles')).data).toMatchObject({
			matches_compared: 8,
			matches_left_out: 0
		});
	});
});

it("gives Tamsin's opponent her team's rating", async () => {
	await signIn(player('oren').accountEmail);
	only(
		...times(5, {
			teamA: [tamsin, bea],
			teamB: [oren, kit],
			prediction: { winChance: 0.25, ownRating: 3.2, opponentRating: 3.7 }
		})
	);
	expect((await map()).data!.matches[0]).toMatchObject({ result: 'loss', opponent_rating: 3.2 });
});

it('is empty for an account with no player', async () => {
	await signIn(VERIFIED_EMAIL);
	mockStore.playerByCode(tamsin)!.accountEmail = null;
	const { data, response } = await map();
	expect(response.status).toBe(200);
	expect(data).toMatchObject({
		state: 'empty',
		needed: 5,
		matches_compared: 0,
		matches_left_out: 0,
		matches: []
	});
});
