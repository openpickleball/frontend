import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { ALPHABET, buildCode } from '../domain/codes';
import { MINOR_PLAYER, MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

// `GET players/{code}/peak-ratings` in the mock, after `get_player_peak_ratings` in the backend
// (backend#417, backend#868, ADR 0079). Made-up players and ratings.

useMockApi();

const player = (key: string) => PLAYERS.find((p) => p.key === key)!;
const [tamsin, oren, bea, saul] = ['tamsin', 'oren', 'bea', 'saul'].map((key) => player(key).code);

let api: Api;

const ask = (code: string, view_as?: 'signed_in') =>
	api.open.GET('/api/v1/players/{code}/peak-ratings', {
		params: { path: { code }, query: { view_as } }
	});
const peaksOf = async (code: string, view_as?: 'signed_in') =>
	(await ask(code, view_as)).data!.peaks;

async function signIn(email: string) {
	mockStore.state.session = null;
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

it('needs a signed-in account', async () => {
	expect((await ask(tamsin)).response.status).toBe(401);
});

describe('signed in as Tamsin', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it("gives her own highs with every date, and none in Singles or women's doubles", async () => {
		const { data } = await ask(tamsin);
		expect(data).toMatchObject({
			code: tamsin,
			window_days: 365,
			minimum_reliability: 60,
			demonstration: true
		});
		expect(data!.replay).not.toBeNull();
		expect(Object.keys(data!.peaks).sort()).toEqual(['doubles', 'mixed_doubles']);
		const { window_peak, lifetime_high } = data!.peaks.doubles;
		expect(window_peak!.reached_on! >= data!.window_start).toBe(true);
		expect(lifetime_high.reached_on! < data!.window_start).toBe(true);
		expect(lifetime_high.rating).toBeGreaterThan(window_peak!.rating);
	});

	it('gives no date of hers in the preview, whose values are the same', async () => {
		const own = (await peaksOf(tamsin)).doubles;
		const { window_peak, lifetime_high } = (await peaksOf(tamsin, 'signed_in')).doubles;
		expect(window_peak).toEqual({ ...own.window_peak, reached_on: null });
		expect(lifetime_high).toEqual({ ...own.lifetime_high, reached_on: null });
	});

	it("gives another player's date on Singles only", async () => {
		const peaks = await peaksOf(oren);
		expect(peaks.singles.window_peak!.reached_on).not.toBeNull();
		expect(peaks.singles.lifetime_high.reached_on).not.toBeNull();
		for (const format of ['doubles', 'doubles_men']) {
			expect(peaks[format].lifetime_high.reached_on).toBeNull();
		}
	});

	it("gives no Singles date once the opponent's account is off", async () => {
		mockStore.accountByEmail(player('nell').accountEmail!)!.active = false;
		const { window_peak, lifetime_high } = (await peaksOf(oren)).singles;
		expect([window_peak!.reached_on, lifetime_high.reached_on]).toEqual([null, null]);
	});

	it('leaves the categories out while the gender division is hidden', async () => {
		mockStore.playerByCode(oren)!.privacy.gender_division_visibility = 'private';
		expect(Object.keys(await peaksOf(oren)).sort()).toEqual(['doubles', 'singles']);
	});

	it('gives Bea one match as both highs', async () => {
		const { singles, ...others } = await peaksOf(bea);
		expect(singles.window_peak).toEqual(singles.lifetime_high);
		expect(others).toEqual({});
	});

	it.each([
		['a player aged 13 to 17', MINOR_PLAYER.code],
		['a ranking player with a rating', RANKING_PLAYERS[0].code]
	])('gives no highs and no replay for %s', async (_, code) => {
		expect((await ask(code)).data).toMatchObject({
			code,
			peaks: {},
			replay: null,
			minimum_reliability: 60
		});
	});

	it('never sends a high under the minimum, or a window high over the lifetime one', async () => {
		for (const { code } of PLAYERS.filter((p) => p.code !== saul)) {
			const { data } = await ask(code);
			for (const { window_peak, lifetime_high } of Object.values(data!.peaks)) {
				for (const high of [window_peak, lifetime_high]) {
					if (high) expect(high.reliability).toBeGreaterThanOrEqual(data!.minimum_reliability);
				}
				expect(window_peak?.rating ?? 0).toBeLessThanOrEqual(lifetime_high.rating);
			}
		}
	});

	it('is the same 404 for an inactive, an unknown and a malformed code', async () => {
		for (const code of [saul, buildCode('player', ALPHABET[2].repeat(7)), 'xyz']) {
			expect((await ask(code)).response.status).toBe(404);
		}
	});

	it('takes a code in any form', async () => {
		expect((await ask(tamsin.replaceAll('-', '').toLowerCase())).data!.code).toBe(tamsin);
	});
});

it('gives Oren his own dates in every format', async () => {
	await signIn(player('oren').accountEmail!);
	for (const { lifetime_high } of Object.values(await peaksOf(oren))) {
		expect(lifetime_high.reached_on).not.toBeNull();
	}
});
