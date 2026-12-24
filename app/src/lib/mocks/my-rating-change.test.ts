/**
 * The mock of `rating_change` on a player's own matches (`GET me/matches`, `GET matches/{code}`):
 * it is the change to the signed-in player's rating, so two players of one match never get the same
 * number by mistake (frontend#921).
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { buildCode } from '../domain/codes';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

// Tamsin and Oren against Rosa and Idris: confirmed and rated, with a made-up change for Tamsin only.
const TOGETHER = buildCode('match', 'ZZZ00000004');

async function signedIn(email: string): Promise<Api> {
	// The mock holds one session, and refuses a sign-in while someone is signed in.
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

describe("a match's change to the signed-in player's rating", () => {
	it("is Tamsin's for Tamsin, and never Tamsin's for her partner", async () => {
		const stored = mockStore.matchByCode(TOGETHER)!;
		stored.ratingDelta = 0.05;
		const read = async (email: string) => {
			const api = await signedIn(email);
			const one = await api.open.GET('/api/v1/matches/{code}', {
				params: { path: { code: TOGETHER } }
			});
			const list = await api.open.GET('/api/v1/me/matches', { params: { query: { limit: 100 } } });
			const row = list.data!.items.find((match) => match.code === TOGETHER)!;
			return [one.data!.rating_change?.delta, row.rating_change?.delta];
		};

		expect(await read(VERIFIED_EMAIL)).toEqual([0.05, 0.05]);
		const partner = await read('oren@example.com');
		expect(partner).not.toContain(0.05);
	});
});
