/**
 * The mock of `set_organizer_listing` (frontend#512, backend ADR 0124), through the real client. It
 * follows the backend's order: the body's schema (422), two-factor, who may act (404), then the two
 * 409s, which only turning the listing on can get. Made-up organizers and players only.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	SCORER_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const UNKNOWN = 'G-ZZZZ-0000';
const UNVERIFIED = 'Only a verified organizer can be listed on openpb.org.';
const AGE = 'Only an admin aged 18 or older can list the organizer on openpb.org.';

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}
const captain = () => signedIn(CAPTAIN_EMAIL);
const send = (api: Api, body: unknown, code: string = BRACKENMOOR) =>
	api.open.PUT('/api/v1/organizer/organizers/{code}/listing', {
		params: { path: { code } },
		body: body as { listed: boolean }
	});
const listedFor = async (api: Api, code: string = BRACKENMOOR) =>
	(await api.open.GET('/api/v1/organizer/organizers')).data?.find((m) => m.organizer === code)
		?.listed;
const captainPlayer = () => mockStore.playerOfAccount(CAPTAIN_EMAIL)!;

describe('PUT /api/v1/organizer/organizers/{code}/listing', () => {
	it('answers the membership, and every member sees the change, on and off', async () => {
		for (const listed of [true, false]) {
			const result = await send(await captain(), { listed });
			expect(result.response.status).toBe(200);
			expect(result.data).toMatchObject({ organizer: BRACKENMOOR, role: 'admin', listed });
			expect(await listedFor(await signedIn(SCORER_EMAIL))).toBe(listed);
		}
	});

	it('needs no recent two-factor step, and takes the same value again', async () => {
		const api = await captain();
		mockStore.ageSteps();
		expect((await send(api, { listed: true })).response.status).toBe(200);
		expect((await send(api, { listed: true })).data?.listed).toBe(true);
	});

	it('is a 401 when nobody is signed in', async () => {
		expect((await send(cookieJarApi(), { listed: true })).response.status).toBe(401);
	});

	it.each([
		[{}, 'body.listed', 'missing'],
		[{ listed: 'true' }, 'body.listed', 'bool_type'],
		[{ listed: 1 }, 'body.listed', 'bool_type'],
		[{ listed: null }, 'body.listed', 'bool_type'],
		[{ listed: true, name: 'x' }, 'body.name', 'extra_forbidden']
	])('is a 422 first for %j', async (body, field, code) => {
		const result = await send(await signedIn(ORGANIZER_EMAIL), body, UNKNOWN);
		expect(result.response.status).toBe(422);
		expect(result.error).toMatchObject({ errors: [{ field, code }] });
	});

	it('is mfa_required before the 404', async () => {
		const result = await send(await signedIn(ORGANIZER_EMAIL), { listed: true }, UNKNOWN);
		expect(result.response.status).toBe(403);
		expect(result.error).toMatchObject({ code: 'mfa_required' });
	});

	it('is a 404 for an unknown organizer, a match manager and an admin on hold', async () => {
		const api = await captain();
		expect((await send(api, { listed: true }, UNKNOWN)).response.status).toBe(404);
		const account = mockStore.accountByEmail(CAPTAIN_EMAIL)!;
		account.organizerHolds = { [BRACKENMOOR]: new Date(Date.now() + 60_000).toISOString() };
		expect((await send(api, { listed: true })).response.status).toBe(404);
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		const scorer = await signedIn(SCORER_EMAIL);
		expect((await send(scorer, { listed: true })).response.status).toBe(404);
	});

	it('is a 409 listing_unverified before the age, and only for turning it on', async () => {
		captainPlayer().birthYear = null;
		const api = await captain();
		const result = await send(api, { listed: true }, MALLOWFEN);
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({ code: 'listing_unverified', message: UNVERIFIED });
		expect((await send(api, { listed: false }, MALLOWFEN)).response.status).toBe(200);
	});

	it.each([
		['under 18', new Date().getUTCFullYear() - 15],
		['with no birth year', null]
	])('is a 409 listing_age for an admin %s, who may still turn it off', async (_, year) => {
		const api = await captain();
		expect((await send(api, { listed: true })).response.status).toBe(200);
		captainPlayer().birthYear = year;
		const result = await send(api, { listed: true });
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({ code: 'listing_age', message: AGE });
		expect(await listedFor(api)).toBe(true);
		expect((await send(api, { listed: false })).data?.listed).toBe(false);
	});

	it('is a 409 listing_age for an admin with no player', async () => {
		mockStore.turnOnTwoFactor(ORGANIZER_EMAIL);
		const api = await signedIn(ORGANIZER_EMAIL);
		const own = mockStore.accountByEmail(ORGANIZER_EMAIL)!.organizers![0].organizer;
		expect((await send(api, { listed: true }, own)).error).toMatchObject({ code: 'listing_age' });
	});
});
