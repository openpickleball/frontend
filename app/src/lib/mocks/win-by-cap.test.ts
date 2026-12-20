/**
 * The mock backend's win-by margin and score cap (frontend#571), as backend `v0.1.3` answers. From
 * `apps/matches/tests/test_win_by_and_score_cap.py`: test names in the backend are in the comments.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, unwrap, type Api } from '../api/index';
import type { components } from '../api/generated/open';
import openJson from '../api/schema/open.json?raw';
import * as models from '../domain/models';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

type Body = components['schemas']['MatchCreateIn'];

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
let api: Api;

afterEach(() => {
	vi.useRealTimers();
});
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
	api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
});

/** Tamsin beats Kit 15-14 to 11, with a cap of 15. */
const capped: Body = {
	format: 'singles',
	played_on: '2026-11-16',
	team_a: [code('tamsin')],
	team_b: [code('kit')],
	games: [{ team_a: 15, team_b: 14 }],
	game_target: 11,
	score_cap: 15
};

const post = (body: unknown) =>
	api.open.POST('/api/v1/matches/', { body: body as Body & { separate_from: string[] } });
const correct = (match: string, body: Body) =>
	api.open.POST('/api/v1/matches/{code}/correction', { params: { path: { code: match } }, body });

async function refusal(body: unknown) {
	const { response, error } = await post(body);
	return [response.status, ...(error?.errors ?? []).map((item) => `${item.field}:${item.code}`)];
}

describe('the mock backend with a win-by and a cap', () => {
	it('lists the same win-by values as the schema', () => {
		const schema = (
			JSON.parse(openJson) as { components: { schemas: { WinBy: { enum: number[] } } } }
		).components.schemas.WinBy;
		expect(schema.enum).toEqual([1, 2]);
		expect(Reflect.get(models, 'WIN_BY_VALUES')).toEqual(schema.enum);
	});

	// test_a_player_submits_a_capped_match, test_a_player_submits_a_win_by_1_match
	it('records both, and sends 2 and null when they are left out', async () => {
		expect(await unwrap(post(capped))).toMatchObject({ win_by: 2, score_cap: 15 });
		const byOne = { ...capped, games: [{ team_a: 11, team_b: 10 }], win_by: 1 as const };
		expect(await unwrap(post({ ...byOne, score_cap: null }))).toMatchObject({
			win_by: 1,
			score_cap: null
		});
		const usual = { ...capped, games: [{ team_a: 11, team_b: 3 }], score_cap: undefined };
		expect(await unwrap(post(usual))).toMatchObject({ win_by: 2, score_cap: null });
	});

	// test_a_capped_game_without_a_cap_is_refused
	it('refuses what the backend refuses, on the same fields', async () => {
		expect(await refusal({ ...capped, score_cap: null })).toEqual([
			422,
			'body.games.0:played_past_target'
		]);
		expect(await refusal({ ...capped, games: [{ team_a: 11, team_b: 5 }], score_cap: 11 })).toEqual(
			[422, 'body.score_cap:invalid']
		);
		expect(await refusal({ ...capped, win_by: 3 })).toEqual([422, 'body.win_by:invalid_choice']);
		expect((await refusal({ ...capped, score_cap: 'x' }))[0]).toBe(422);
	});

	// test_a_player_correction_keeps_the_cap_unless_sent
	it("keeps the old match's in a correction unless they are sent", async () => {
		const byOne = { ...capped, games: [{ team_a: 13, team_b: 12 }], win_by: 1 as const };
		const created = await unwrap(post(byOne));
		// Left out: JSON drops an undefined value.
		const without = { ...byOne, win_by: undefined, score_cap: undefined };
		const kept = await unwrap(
			correct(created.code, { ...without, games: [{ team_a: 15, team_b: 14 }] })
		);
		expect(kept).toMatchObject({ win_by: 1, score_cap: 15 });
		const removed = await unwrap(
			correct(kept.code, {
				...without,
				games: [{ team_a: 11, team_b: 4 }],
				win_by: 2,
				score_cap: null
			})
		);
		expect(removed).toMatchObject({ win_by: 2, score_cap: null });
	});
});
