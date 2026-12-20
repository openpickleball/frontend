import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApi, type Api } from '#lib/api/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import {
	fetchPartnerStats,
	fetchPlayerProfile,
	fetchPlayerStats,
	fetchRatingHistory,
	fetchRatings,
	isOwnPlayer
} from './services.js';

// Each player read sends `view_as` only when asked to, so a preview is the backend's own answer
// (backend ADR 0098) and every other page sends what it always did. Made-up players.

useMockApi();

const BASE = 'http://localhost';
const CODE = PLAYERS.find((p) => p.key === 'tamsin')!.code;

let sent: string[];
let api: Api;

beforeEach(() => {
	sent = [];
	api = createApi({
		baseUrl: BASE,
		getCookies: () => '',
		fetch: async (input, init) => {
			const url = new URL(new Request(input, init).url);
			sent.push(url.pathname.replace(`/api/v1/players/${CODE}`, '') + url.search);
			return HttpResponse.json({ code: 'not_found', message: 'Not found.' }, { status: 404 });
		}
	});
});

describe.each([
	['fetchPlayerProfile', fetchPlayerProfile, ''],
	['fetchRatings', fetchRatings, '/ratings'],
	['fetchPlayerStats', fetchPlayerStats, '/stats'],
	['fetchPartnerStats', fetchPartnerStats, '/stats/partners']
])('%s', (_name, read, path) => {
	it('asks for the preview with view_as, and for nothing more without it', async () => {
		await read(CODE, { api });
		await read(CODE, { api, viewAs: 'signed_in' });
		expect(sent).toEqual([path, `${path}?view_as=signed_in`]);
	});
});

describe('fetchRatingHistory', () => {
	it('asks for the preview with view_as, and for nothing more without it', async () => {
		await fetchRatingHistory(CODE, 100, { api, limit: 100 });
		await fetchRatingHistory(CODE, 100, { api, limit: 100, viewAs: 'signed_in' });
		expect(sent).toEqual([
			'/rating-history?limit=100&offset=100',
			'/rating-history?limit=100&offset=100&view_as=signed_in'
		]);
	});
});

describe('isOwnPlayer', () => {
	const answer = (status: number, body: object) =>
		server.use(http.get(`${BASE}/api/v1/players/:code`, () => HttpResponse.json(body, { status })));
	const refusal = (code: string) => ({
		code: 'validation_error',
		message: 'The request is not valid.',
		errors: [{ field: 'query.view_as', code, message: 'Made-up words.' }]
	});
	const ask = () =>
		isOwnPlayer(CODE, { api: createApi({ baseUrl: BASE, getCookies: () => '', fetch }) });

	it('asks with one preview read of the profile', async () => {
		await isOwnPlayer(CODE, { api });
		expect(sent).toEqual(['?view_as=signed_in']);
	});

	it('is true when the backend answers', async () => {
		answer(200, { code: CODE });
		expect(await ask()).toBe(true);
	});

	it('is false for a 404 and for not_own_player', async () => {
		answer(404, { code: 'not_found', message: 'Not found.' });
		expect(await ask()).toBe(false);
		answer(422, refusal('not_own_player'));
		expect(await ask()).toBe(false);
	});

	it('throws for anything else, another 422 included', async () => {
		answer(422, refusal('invalid_choice'));
		await expect(ask()).rejects.toMatchObject({ status: 422 });
		answer(403, { code: 'agreements_required', message: 'Accept them.' });
		await expect(ask()).rejects.toMatchObject({ code: 'agreements_required' });
		answer(500, { code: 'server_error', message: 'Boom.' });
		await expect(ask()).rejects.toMatchObject({ kind: 'server' });
		server.use(http.get(`${BASE}/api/v1/players/:code`, () => HttpResponse.error()));
		await expect(ask()).rejects.toMatchObject({ kind: 'network' });
	});
});
