/**
 * The mock backend on two matches of the same teams on one day (frontend#783), for a player's own
 * report, as backend ADR 0148 and `apps/matches/repeats.py` answer. Made-up players.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, unwrap, type Api } from '../api/index';
import type { components } from '../api/generated/open';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

type Body = components['schemas']['MatchSubmitIn'];

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
});

/** Tamsin beats Kit 11-6 today. */
const first: Body = {
	format: 'singles',
	played_on: new Date().toISOString().slice(0, 10),
	team_a: [code('tamsin')],
	team_b: [code('kit')],
	games: [{ team_a: 11, team_b: 6 }],
	separate_from: []
};
const otherScores: Body = { ...first, games: [{ team_a: 4, team_b: 11 }] };

const post = (body: unknown) => api.open.POST('/api/v1/matches/', { body: body as Body });
const stored = (match: string) => mockStore.matchByCode(match)!;

describe('an earlier report with the same scores', () => {
	it('is refused with its code until it is named', async () => {
		const earlier = await unwrap(post(first));
		const refused = await post(first);
		expect(refused.response.status).toBe(409);
		expect(refused.error?.errors[0]).toMatchObject({ existing_code: earlier.code });

		const second = await unwrap(post({ ...first, separate_from: [earlier.code] }));
		expect(second.code).not.toBe(earlier.code);
		expect(second.another_match).toBe(true);
		expect(earlier.another_match).toBe(false);
		expect(stored(earlier.code).hold).toBeUndefined();
		expect(stored(second.code).hold).toBeUndefined();
	});

	it('refuses with the next one when only some are named', async () => {
		const one = await unwrap(post(first));
		const two = await unwrap(post({ ...first, separate_from: [one.code] }));
		const refused = await post({ ...first, separate_from: [one.code] });
		expect(refused.error?.errors[0]).toMatchObject({ existing_code: two.code });
	});

	it('is read in any case and with no hyphens', async () => {
		const earlier = await unwrap(post(first));
		const typed = earlier.code.toLowerCase().replaceAll('-', '');
		expect((await post({ ...first, separate_from: [typed] })).response.status).toBe(201);
	});
});

describe('an earlier report with other scores', () => {
	it('holds both matches when it is not named', async () => {
		const earlier = await unwrap(post(first));
		const second = await unwrap(post(otherScores));
		expect(second.another_match).toBe(false);
		expect(stored(earlier.code).hold).toBeDefined();
		expect(stored(second.code).hold).toBeDefined();
	});

	it('holds nothing when it is named', async () => {
		const earlier = await unwrap(post(first));
		const second = await unwrap(post({ ...otherScores, separate_from: [earlier.code] }));
		expect(second.another_match).toBe(true);
		expect(stored(earlier.code).hold).toBeUndefined();
		expect(stored(second.code).hold).toBeUndefined();
	});
});

it('holds the new match with a report that is named while it is disputed', async () => {
	const earlier = await unwrap(post(first));
	stored(earlier.code).status = 'disputed';
	const second = await unwrap(post({ ...first, separate_from: [earlier.code] }));
	expect(second.another_match).toBe(true);
	expect(stored(second.code).hold).toBeDefined();
});

describe('a code that does not fit', () => {
	it('has no effect and no error', async () => {
		const result = await unwrap(
			post({ ...first, separate_from: ['not a code', 'M-AAAA-AAAA-AAAA'] })
		);
		expect(result.another_match).toBe(false);
	});

	it("can't name a match an organizer recorded", async () => {
		const earlier = await unwrap(post(first));
		stored(earlier.code).event = { code: 'E-MADE-UP01', name: 'Made-up League', organizer: 'O-1' };
		const refused = await post({ ...first, separate_from: [earlier.code] });
		expect(refused.response.status).toBe(409);
	});
});

describe('the shape of separate_from', () => {
	it.each([
		['not a list', 'M-1', 'body.separate_from', 'list_type'],
		['more than 10', Array(11).fill('M-1'), 'body.separate_from', 'too_long'],
		['something that is not text', [7], 'body.separate_from.0', 'string_type'],
		['a code too long to be one', ['M'.repeat(65)], 'body.separate_from.0', 'string_too_long']
	])('refuses %s', async (_, value, field, issue) => {
		const refused = await post({ ...first, separate_from: value });
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors).toMatchObject([{ field, code: issue }]);
	});

	it('may be left out', async () => {
		expect((await post({ ...first, separate_from: undefined })).response.status).toBe(201);
	});
});
