import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/highlights` in the mock, after `get_my_highlights` in the backend (backend#849).
// Made-up players, matches, chances and ratings.

useMockApi();

const player = (key: string) => PLAYERS.find((p) => p.key === key)!;
const [tamsin, oren, bea, kit, saul] = ['tamsin', 'oren', 'bea', 'kit', 'saul'].map(
	(key) => player(key).code
);

let api: Api;

type Format = 'singles' | 'doubles';
const ask = (query: { format: Format }) =>
	api.open.GET('/api/v1/me/insights/highlights', { params: { query } });
const highlights = (format: Format = 'doubles') => ask({ format });

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

/** A counted doubles match that Tamsin and Oren won against Bea and Kit, a day later per call. */
let made = 0;
function match(more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'doubles',
		playedOn: `2026-10-${String(made).padStart(2, '0')}`,
		teamA: [tamsin, oren],
		teamB: [bea, kit],
		games: [{ a: 11, b: 9 }],
		seq: made,
		prediction: { winChance: 0.5, ownRating: 3.5, opponentRating: 3.5 },
		...more
	};
}
const LOST = { games: [{ a: 9, b: 11 }] };
const TIED = {
	games: [
		{ a: 9, b: 11 },
		{ a: 11, b: 9 }
	]
};
const chance = (winChance: number | null) => ({
	prediction: { winChance, ownRating: 3.5, opponentRating: 3.5 }
});
/** The other team is rated this much above Tamsin's. */
const gap = (difference: number) => ({
	prediction: { winChance: 0.5, ownRating: 3.1, opponentRating: 3.1 + difference }
});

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
	expect((await highlights()).response.status).toBe(401);
});

describe('signed in as Tamsin', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('is never stored, and refuses a wrong or missing format', async () => {
		expect((await highlights()).response.headers.get('Cache-Control')).toContain('no-store');
		for (const [query, code] of [
			[{ format: 'mixed_doubles' }, 'invalid_choice'],
			[{}, 'missing']
		] as const) {
			const { error, response } = await ask(query as { format: Format });
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.format', code }] });
		}
	});

	it('compares only her matches that count in the format, and counts the rest it can', async () => {
		only(
			match(),
			match({ status: 'pending' }),
			match({ hold: { vouched: [], otherVouched: false } }),
			match({ teamA: [oren, kit], teamB: [bea, saul] }),
			match({ format: 'singles', teamA: [tamsin], teamB: [bea] }),
			match({ prediction: undefined }),
			match({ teamB: [bea, saul] })
		);
		expect((await highlights()).data).toMatchObject({
			format: 'doubles',
			demonstration: true,
			matches_compared: 1,
			matches_left_out: 2
		});
		expect((await highlights('singles')).data).toMatchObject({
			matches_compared: 1,
			matches_left_out: 0
		});
	});

	it('lists the upsets each way, newest first, always with her own chance', async () => {
		only(
			match({ code: 'won old', ...chance(0.31) }),
			match({ code: 'won new', ...chance(0.399) }),
			match({ code: 'won at 40', ...chance(0.4) }),
			match({ code: 'lost', ...LOST, ...chance(0.68) }),
			match({ code: 'lost at 60', ...LOST, ...chance(0.6) }),
			match({ code: 'as expected', ...LOST, ...chance(0.31) }),
			match({ code: 'tied', ...TIED, ...chance(0.31) }),
			match({ code: 'no chance', ...chance(null) })
		);
		const upsets = (await highlights()).data!.upsets;
		expect(upsets).toMatchObject({
			state: 'ready',
			minimum: 1,
			needed: 0,
			won_count: 2,
			lost_count: 1,
			matches_left_out: 1
		});
		expect(upsets.won.map((one) => [one.code, one.win_chance])).toEqual([
			['won new', 0.399],
			['won old', 0.31]
		]);
		expect(upsets.lost.map((one) => [one.code, one.win_chance])).toEqual([['lost', 0.68]]);
		expect(upsets.lost[0]).toMatchObject({
			result: 'loss',
			opponents: [
				{ code: bea, display_name: mockStore.playerByCode(bea)!.displayName },
				{ code: kit, display_name: mockStore.playerByCode(kit)!.displayName }
			]
		});
	});

	it('lists the newest 10 upsets and counts them all', async () => {
		only(...times(12, chance(0.2)));
		const { upsets } = (await highlights()).data!;
		expect(upsets.won_count).toBe(12);
		expect(upsets.won.map((one) => one.code)).toEqual(
			Array.from({ length: 10 }, (_, index) => `M-TEST-${12 - index}`)
		);
	});

	it('lists her 5 wins against the highest rated teams, from 3 wins on', async () => {
		only(match(gap(0.1)), match({ ...LOST, ...gap(0.9) }), match(gap(0.4)));
		expect((await highlights()).data!.best_wins).toEqual({
			state: 'sparse',
			minimum: 3,
			needed: 1,
			wins_count: 2,
			matches: []
		});
		// The two at the same rating are newest first.
		mockStore.state.matches.push(...[0.4, 0.2, 0, 0.6].map((difference) => match(gap(difference))));
		const best = (await highlights()).data!.best_wins;
		expect(best).toMatchObject({ state: 'ready', needed: 0, wins_count: 6 });
		expect(best.matches.map((one) => one.code)).toEqual([
			'M-TEST-7',
			'M-TEST-4',
			'M-TEST-3',
			'M-TEST-5',
			'M-TEST-1'
		]);
	});

	it('sorts her matches into the five gaps, each end where the backend has it', async () => {
		// Float noise: 3.1 + 0.3 - 3.1 is a little off 0.3.
		only(...[-0.31, -0.3, -0.29, -0.1, -0.09, 0, 0.09, 0.1, 0.29, 0.3].map((d) => match(gap(d))));
		const gaps = (await highlights()).data!.rating_gaps;
		expect(
			gaps.map((one) => [one.name, one.gap_from, one.gap_to, one.matches_count, one.state])
		).toEqual([
			['much_lower', null, -0.3, 2, 'sparse'],
			['lower', -0.3, -0.1, 2, 'sparse'],
			['even', -0.1, 0.1, 3, 'sparse'],
			['higher', 0.1, 0.3, 2, 'sparse'],
			['much_higher', 0.3, null, 1, 'sparse']
		]);
	});

	it('gives a group its share from 5 matches on, out of those with a winner', async () => {
		only(...times(3), match(LOST));
		const even = async () => (await highlights()).data!.rating_gaps[2];
		expect(await even()).toMatchObject({ needed: 1, won: 3, lost: 1, share: null });
		mockStore.state.matches.push(match(TIED));
		expect(await even()).toMatchObject({
			state: 'ready',
			minimum: 5,
			needed: 0,
			matches_count: 5,
			won: 3,
			lost: 1,
			share: 0.75
		});
		only(...times(5, TIED));
		expect(await even()).toMatchObject({ state: 'ready', won: 0, lost: 0, share: null });
	});

	it('has upsets each way, best wins and a group with a share in the Doubles fixtures', async () => {
		const { data } = await highlights();
		expect(data).toMatchObject({
			matches_compared: 7,
			matches_left_out: 2,
			upsets: { won_count: 2, lost_count: 1 },
			best_wins: { state: 'ready', wins_count: 6 }
		});
		expect(data!.rating_gaps.filter((one) => one.share !== null)).toHaveLength(1);
	});

	it('has no upset and no group with a share in the Singles fixtures', async () => {
		const { data } = await highlights('singles');
		expect(data).toMatchObject({
			matches_compared: 8,
			matches_left_out: 0,
			upsets: { state: 'empty', needed: 1, won: [], lost: [] },
			best_wins: { state: 'ready', wins_count: 7 }
		});
		expect(data!.rating_gaps.every((one) => one.share === null)).toBe(true);
	});
});

it("gives Tamsin's opponent the other side of the chance and the ratings", async () => {
	await signIn(player('oren').accountEmail);
	only(
		match({
			teamA: [tamsin, bea],
			teamB: [oren, kit],
			prediction: { winChance: 0.25, ownRating: 3.2, opponentRating: 3.7 }
		})
	);
	const { data } = await highlights();
	expect(data!.upsets.lost).toMatchObject([{ win_chance: 0.75, opponent_rating: 3.2 }]);
	expect(data!.rating_gaps[0]).toMatchObject({ name: 'much_lower', matches_count: 1, lost: 1 });
});

it('is empty in every part for an account with no player', async () => {
	await signIn(VERIFIED_EMAIL);
	mockStore.playerByCode(tamsin)!.accountEmail = null;
	const { data, response } = await highlights();
	expect(response.status).toBe(200);
	expect(data).toMatchObject({
		matches_compared: 0,
		matches_left_out: 0,
		upsets: { state: 'empty' },
		best_wins: { state: 'empty', needed: 3 }
	});
	expect(data!.rating_gaps.map((one) => one.state)).toEqual(Array(5).fill('empty'));
});
