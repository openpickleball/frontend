import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { fetchPlayerStats } from './services.js';

useMockApi();

const playerCode = (key: string) => PLAYERS.find((p) => p.key === key)?.code as string;
const tamsin = playerCode('tamsin');

let api: Api;

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
}

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

describe('fetchPlayerStats', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('reads your own stats in every format, Singles and Doubles first, as sent', async () => {
		const found = await fetchPlayerStats(tamsin, { api });
		expect(found?.demonstration).toBe(true);
		expect(found?.formats.map((f) => f.format)).toEqual([
			'singles',
			'doubles',
			'mixed_doubles',
			'doubles_women'
		]);
		const mixed = found?.formats[2];
		// A tied match: played, but neither a win nor a loss.
		expect(mixed?.matchesPlayed).toBe(212);
		expect((mixed?.wins ?? 0) + (mixed?.losses ?? 0)).toBeLessThan(212);
		expect(mixed?.demonstration).toBe(true);
	});

	it('keeps a null average null, and singles has no partner or opponent average', async () => {
		const found = await fetchPlayerStats(tamsin, { api });
		const women = found?.formats.find((f) => f.format === 'doubles_women');
		expect(women?.averagePartnerRating).toBeNull();
		expect(women?.averagePartnerReliability).toBeNull();
		expect(women?.averageOpponentRating).not.toBeNull();
		const singles = found?.formats.find((f) => f.format === 'singles');
		expect(singles?.averagePartnerRating).toBeNull();
		expect(singles?.averageOpponentRating).toBeNull();
	});

	it('is an empty list for a player with no counted match', async () => {
		expect(await fetchPlayerStats(playerCode('idris'), { api })).toEqual({
			demonstration: true,
			formats: []
		});
	});

	it('gives another player only singles and doubles', async () => {
		const found = await fetchPlayerStats(playerCode('oren'), { api });
		expect(found?.formats.map((f) => f.format)).toEqual(['doubles']);
	});

	it.each([
		['an inactive account', () => playerCode('saul')],
		['an unknown code', () => 'P-AAAA-AAAA'],
		["another player's private stats", () => playerCode('nell')]
	])('is null for %s (404)', async (_, code) => {
		expect(await fetchPlayerStats(code(), { api })).toBeNull();
	});

	it("leaves out another player's partner and opponent averages when their match history is private", async () => {
		const oren = mockStore.playerByCode(playerCode('oren'));
		if (oren) oren.privacy.match_history_visibility = 'private';
		const [doubles] = (await fetchPlayerStats(playerCode('oren'), { api }))?.formats ?? [];
		expect(doubles.matchesPlayed).toBeGreaterThan(0);
		expect(doubles.averagePartnerRating).toBeNull();
		expect(doubles.averagePartnerReliability).toBeNull();
		expect(doubles.averageOpponentRating).toBeNull();
		expect(doubles.averageOpponentReliability).toBeNull();
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code/stats',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchPlayerStats(tamsin, { api })).rejects.toBeInstanceOf(AppError);
	});
});
