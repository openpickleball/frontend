import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `GET me/insights/group-standing` in the mock, after `apps/insights/group_standing.py` in the
// backend (backend#893, ADR 0168). The mock's chart is of 1 Dec 2026. Made-up players and ratings.

useMockApi();

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!.code;
const me = () => mockStore.playerByCode(tamsin)!;
const doubles = () => mockStore.state.ratings[tamsin].doubles!;

let api: Api;

const ask = (query: object) =>
	api.open.GET('/api/v1/me/insights/group-standing', {
		params: { query: query as { rating_format: 'singles' | 'doubles' } }
	});
const standing = async (rating_format: 'singles' | 'doubles' = 'doubles') =>
	(await ask({ rating_format })).data!;
const reasons = async (rating_format?: 'singles' | 'doubles') => {
	const { age, division } = await standing(rating_format);
	return [age.reason, division.reason];
};

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
	api = cookieJarApi();
	await api.initCsrf();
});

afterEach(() => void vi.useRealTimers());

it('needs a signed-in account', async () => {
	expect((await ask({ rating_format: 'doubles' })).response.status).toBe(401);
});

describe('signed in as Tamsin', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('compares her Doubles with each chart, never stored, and has no settled Singles', async () => {
		const { data, response } = await ask({ rating_format: 'doubles' });
		expect(response.headers.get('Cache-Control')).toContain('no-store');
		expect(data).toEqual({
			rating_format: 'doubles',
			age: {
				standing: 'middle_or_below',
				group: '30 to 39',
				released_on: '2026-12-01',
				reason: null
			},
			division: {
				standing: 'top_50',
				group: 'womens',
				released_on: '2026-12-01',
				reason: null
			},
			demonstration: true
		});
		expect(await standing('singles')).toMatchObject({
			rating_format: 'singles',
			age: { standing: null, group: null, released_on: null, reason: 'not_established' },
			division: { standing: null, group: null, released_on: null, reason: 'not_established' }
		});
	});

	it('refuses a wrong or missing format', async () => {
		for (const [query, code] of [
			[{ rating_format: 'mixed_doubles' }, 'invalid_choice'],
			[{}, 'missing']
		] as const) {
			const { error, response } = await ask(query);
			expect(response.status).toBe(422);
			expect(error).toMatchObject({ errors: [{ field: 'query.rating_format', code }] });
		}
	});

	// The women's division: a median of 3.3 and a middle half up to 3.8. The margin is 0.05.
	it.each([
		[3.3499, 'middle_or_below'],
		[3.35, 'top_50'],
		[3.8499, 'top_50'],
		[3.85, 'top_25']
	] as const)('gives a rating of %s the standing %s', async (rating, expected) => {
		doubles().rating = rating;
		expect((await standing()).division.standing).toBe(expected);
	});

	// The men's middle half goes up to 4.1.
	it.each([
		['mens', 4.1499, 'top_50'],
		['mens', 4.15, 'top_25']
	] as const)('uses the division of the player: %s at %s', async (division, rating, expected) => {
		me().genderDivision = division;
		doubles().rating = rating;
		expect((await standing()).division).toMatchObject({ standing: expected, group: division });
	});

	it('gives the first reason that fits, in the order of the backend', async () => {
		doubles().provisional = true;
		expect(await reasons()).toEqual(['provisional', 'provisional']);
		doubles().established = false;
		expect(await reasons()).toEqual(['not_established', 'not_established']);
		me().privacy.age_group_visibility = 'private';
		expect(await reasons()).toEqual(['detail_hidden', 'not_established']);
		me().privacy.gender_division_visibility = 'private';
		expect(await reasons()).toEqual(['detail_hidden', 'detail_hidden']);
		me().privacy.ranking_visibility = 'private';
		expect(await reasons()).toEqual(['not_in_rankings', 'not_in_rankings']);
		me().birthYear = 2010;
		expect(await reasons()).toEqual(['under_18', 'under_18']);
	});

	it("goes by the age on January 1 of the chart's year in the age group only", async () => {
		// 18 since the end of May 2026.
		[me().birthYear, me().birthMonth] = [2008, 5];
		expect(await reasons()).toEqual(['under_18', null]);
		// 39 on January 1, and 40 since the end of January.
		[me().birthYear, me().birthMonth] = [1986, 1];
		expect((await standing()).age.group).toBe('30 to 39');
	});

	it('needs a group of 50 players, and a chart', async () => {
		// Both 18 to 29 and 60 and over have 20 to 49 players in the mock.
		me().birthYear = 2000;
		expect(await reasons()).toEqual(['not_enough_players', null]);
		me().birthYear = 1950;
		expect(await reasons()).toEqual(['not_enough_players', null]);
		// Neither chart of Singles shows yet.
		mockStore.state.ratings[tamsin].singles = { ...doubles() };
		expect(await reasons('singles')).toEqual(['not_enough_players', 'not_enough_players']);
	});

	it('has nothing to compare for a player whose birth date was removed', async () => {
		[me().birthYear, me().birthMonth] = [null, null];
		expect(await reasons()).toEqual(['unavailable', 'unavailable']);
	});
});

it('has no settled rating for an account with no player', async () => {
	await signIn(VERIFIED_EMAIL);
	mockStore.state.players = mockStore.state.players.filter((player) => player.code !== tamsin);
	expect(await reasons()).toEqual(['not_established', 'not_established']);
});
