import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS } from './fixtures';
import { cookieJarApi, useMockApi } from './node';

// `GET players/{code}/stats/performance` in the mock, for a player other than Tamsin. The fixtures
// hold the share predicted for Tamsin's team, and the answer is from the signed-in player's side.

useMockApi();

const oren = PLAYERS.find((p) => p.key === 'oren')!;

let api: Api;

/** Oren's own match on `playedOn`, as sent. */
async function played(format: 'singles' | 'doubles', playedOn: string) {
	const { data } = await api.open.GET('/api/v1/players/{code}/stats/performance', {
		params: { path: { code: oren.code }, query: { format } }
	});
	return data?.matches.find((one) => one.played_on === playedOn);
}

beforeEach(async () => {
	// Only the date, so the requests' own timers run.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T09:00:00Z') });
	api = cookieJarApi();
	await api.initCsrf();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: oren.accountEmail, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
});

afterEach(() => vi.useRealTimers());

it("gives Tamsin's opponent the rest of the share predicted for her team", async () => {
	const match = await played('singles', '2026-10-22');
	expect(match?.expected_share).toBeCloseTo(0.428, 6);
	expect(match?.actual_share).toBeCloseTo(25 / 56, 6);
	expect(match?.difference).toBeCloseTo(25 / 56 - 0.428, 6);
});

it("gives Tamsin's partner the share predicted for her team", async () => {
	const match = await played('doubles', '2026-10-15');
	expect(match?.expected_share).toBeCloseTo(0.602, 6);
	expect(match?.actual_share).toBeCloseTo(22 / 32, 6);
});
