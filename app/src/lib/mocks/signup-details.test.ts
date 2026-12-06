/**
 * The sign-up details the backend keeps with the account (backend#476, ADR 0094), against the
 * mock handlers: sign-up stores them, verifying creates the player while the sign-up password
 * stands, `GET me/signup-details` shows them otherwise, and `POST me/player` confirms ({}) or
 * replaces them. Every name and date here is made up.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, createApi, unwrap } from '../api';
import { MOCK_PASSWORD, UNVERIFIED_EMAIL, VERIFIED_EMAIL, WAITING_EMAIL } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const BASE = 'http://localhost';
const PASSWORD = 'a-fine-password-9';
const NEW_PASSWORD = 'another-fine-password-7';

function browser() {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies });
}

type Api = ReturnType<typeof browser>;

const BORN = {
	birth_year: 1990,
	birth_month: 6,
	gender_division: 'mens',
	first_name: 'Sam',
	last_name: 'Rivera',
	city: 'Vexmoor',
	region: 'Norvane',
	accepted_terms: true,
	accepted_privacy: true
} as const;

const STORED = {
	birthYear: 1990,
	birthMonth: 6,
	genderDivision: 'mens',
	firstName: 'Sam',
	lastName: 'Rivera',
	city: 'Vexmoor',
	region: 'Norvane'
};

async function start(): Promise<Api> {
	const api = browser();
	await api.initCsrf();
	return api;
}

async function signup(api: Api, email: string, extra: Record<string, unknown> = {}) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/signup', {
		params: allauthParams,
		body: { ...BORN, email, password: PASSWORD, ...extra } as never
	});
	return { status: result.response.status, body: result.error ?? result.data };
}

async function verify(api: Api, email: string) {
	const key = mockStore.state.outbox.findLast((m) => m.to === email && m.kind === 'verify_email')
		?.key as string;
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/email/verify', {
		params: allauthParams,
		body: { key }
	});
	expect(result.response.status).toBe(401);
}

async function login(api: Api, email: string, password = PASSWORD) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});
	expect(result.response.status).toBe(200);
}

/** Reset the password from the mailed link, as the reset page does. */
function resetPassword(email: string) {
	mockStore.requestPasswordReset(email);
	const key = mockStore.state.outbox.findLast((m) => m.to === email && m.kind === 'reset_password')
		?.key as string;
	expect(mockStore.resetPassword(key, NEW_PASSWORD)).toBe(true);
}

describe('sign-up stores the details with the account', () => {
	it('stores them for a new address', async () => {
		const api = await start();
		const email = 'stored.new@example.com';
		await signup(api, email);
		expect(mockStore.storedSignupDetails(email)).toEqual(STORED);
	});

	it('stores nothing on any account for a taken address, and answers the same', async () => {
		const api = await start();
		const fresh = await signup(api, 'stored.fresh@example.com');
		mockStore.logout();
		const before = structuredClone(mockStore.state.accounts);
		const taken = await signup(api, UNVERIFIED_EMAIL);
		expect(taken).toEqual(fresh);
		const after = mockStore.state.accounts.filter((a) => a.email !== 'stored.fresh@example.com');
		expect(after).toEqual(before.filter((a) => a.email !== 'stored.fresh@example.com'));
		expect(mockStore.storedSignupDetails(UNVERIFIED_EMAIL)).toBeNull();
	});
});

describe('verifying the address creates the player from them', () => {
	it('makes an adult "First Last" with the city and region, and drops the row and session hold', async () => {
		const api = await start();
		const email = 'verify.adult@example.com';
		await signup(api, email);
		await verify(api, email);
		expect(mockStore.storedSignupDetails(email)).toBeNull();
		expect(mockStore.state.signupHold ?? null).toBeNull();
		await login(api, email);
		const player = await unwrap(api.open.GET('/api/v1/me/player'));
		expect(player).toMatchObject({
			display_name: 'Sam Rivera',
			legal_name: 'Sam Rivera',
			birth_year: 1990,
			birth_month: 6,
			gender_division: 'mens',
			city: 'Vexmoor',
			region: 'Norvane'
		});
		expect(player.privacy.search_visibility).toBe('signed_in');
	});

	it('makes a player aged 13 to 17 "First L." with private settings', async () => {
		const api = await start();
		const email = 'verify.teen@example.com';
		await signup(api, email, { birth_year: new Date().getUTCFullYear() - 15, birth_month: 1 });
		await verify(api, email);
		await login(api, email);
		const player = await unwrap(api.open.GET('/api/v1/me/player'));
		expect(player.display_name).toBe('Sam R.');
		expect(player.privacy.search_visibility).toBe('private');
		expect(player.privacy.name_format).toBe('first_last_initial');
	});

	it('still makes it after a logout, as on another device', async () => {
		const api = await start();
		const email = 'verify.elsewhere@example.com';
		await signup(api, email);
		mockStore.logout();
		const other = await start();
		await verify(other, email);
		expect(mockStore.playerOfAccount(email)?.displayName).toBe('Sam Rivera');
	});

	it('makes none after a password reset, and keeps the row', async () => {
		const api = await start();
		const email = 'verify.reset@example.com';
		await signup(api, email);
		resetPassword(email);
		await verify(api, email);
		expect(mockStore.playerOfAccount(email)).toBeUndefined();
		expect(mockStore.storedSignupDetails(email)).toEqual(STORED);
	});

	it('makes none after a password change, and keeps the row', async () => {
		const api = await start();
		const email = 'verify.change@example.com';
		await signup(api, email);
		mockStore.changePassword(mockStore.accountByEmail(email)!, NEW_PASSWORD);
		await verify(api, email);
		expect(mockStore.playerOfAccount(email)).toBeUndefined();
		expect(mockStore.storedSignupDetails(email)).toEqual(STORED);
	});
});

describe('GET me/signup-details', () => {
	it('is 401 when nobody is signed in', async () => {
		const api = await start();
		const result = await api.open.GET('/api/v1/me/signup-details');
		expect(result.response.status).toBe(401);
	});

	it('shows the waiting details after a reset before verifying', async () => {
		const api = await start();
		const email = 'details.reset@example.com';
		await signup(api, email);
		resetPassword(email);
		await verify(api, email);
		await login(api, email, NEW_PASSWORD);
		expect((await api.open.GET('/api/v1/me/player')).response.status).toBe(404);
		expect(await unwrap(api.open.GET('/api/v1/me/signup-details'))).toEqual({
			first_name: 'Sam',
			last_name: 'Rivera',
			birth_year: 1990,
			birth_month: 6,
			gender_division: 'mens',
			city: 'Vexmoor',
			region: 'Norvane'
		});
	});

	it('shows the seeded account its waiting details', async () => {
		const api = await start();
		await login(api, WAITING_EMAIL, MOCK_PASSWORD);
		const result = await api.open.GET('/api/v1/me/signup-details');
		expect(result.response.status).toBe(200);
	});

	it('is 404 with one message when none wait, or the address is not verified', async () => {
		const api = await start();
		await login(api, VERIFIED_EMAIL, MOCK_PASSWORD);
		const none = await api.open.GET('/api/v1/me/signup-details');
		expect(none.response.status).toBe(404);

		mockStore.state.accounts.find((a) => a.email === WAITING_EMAIL)!.verified = false;
		mockStore.state.session = {
			email: WAITING_EMAIL,
			at: 0,
			stage: null,
			mfaAt: null,
			reauthAt: null
		};
		const unverified = await api.open.GET('/api/v1/me/signup-details');
		expect(unverified.response.status).toBe(404);
		expect(unverified.error).toEqual(none.error);
		expect(none.error?.message).toBe('No signup details are waiting for this account.');
	});
});

describe('POST me/player with waiting details', () => {
	async function waiting(): Promise<Api> {
		const api = await start();
		await login(api, WAITING_EMAIL, MOCK_PASSWORD);
		return api;
	}

	it('confirms them with {}: 201, and the row goes', async () => {
		const api = await waiting();
		const stored = await unwrap(api.open.GET('/api/v1/me/signup-details'));
		const made = await api.open.POST('/api/v1/me/player', { body: {} });
		expect(made.response.status).toBe(201);
		expect(made.data).toMatchObject({
			first_name: stored.first_name,
			last_name: stored.last_name,
			birth_year: stored.birth_year,
			birth_month: stored.birth_month,
			gender_division: stored.gender_division,
			city: stored.city,
			region: stored.region
		});
		expect(mockStore.storedSignupDetails(WAITING_EMAIL)).toBeNull();
		expect((await api.open.GET('/api/v1/me/signup-details')).response.status).toBe(404);
	});

	it('replaces them with a body that has profile fields', async () => {
		const api = await waiting();
		const made = await api.open.POST('/api/v1/me/player', {
			body: {
				first_name: 'Wren',
				last_name: 'Holt',
				birth_year: 1985,
				birth_month: 2,
				gender_division: 'womens'
			}
		});
		expect(made.response.status).toBe(201);
		expect(made.data).toMatchObject({
			display_name: 'Wren Holt',
			birth_year: 1985,
			gender_division: 'womens',
			city: '',
			region: ''
		});
		expect(mockStore.storedSignupDetails(WAITING_EMAIL)).toBeNull();
	});

	it('names each missing field when a replacing body leaves some out', async () => {
		const api = await waiting();
		const result = await api.open.POST('/api/v1/me/player', { body: { first_name: 'Wren' } });
		expect(result.response.status).toBe(422);
		expect(result.error?.errors.map((e) => [e.field, e.code])).toContainEqual([
			'body.last_name',
			'missing'
		]);
		expect(mockStore.storedSignupDetails(WAITING_EMAIL)).not.toBeNull();
	});

	it('answers 200 with the player an account has, and drops its row', async () => {
		const api = browser();
		await api.initCsrf();
		await login(api, VERIFIED_EMAIL, MOCK_PASSWORD);
		mockStore.storeSignupDetails(VERIFIED_EMAIL, STORED);
		const existing = await unwrap(api.open.GET('/api/v1/me/player'));
		const result = await api.open.POST('/api/v1/me/player', { body: {} });
		expect(result.response.status).toBe(200);
		expect(result.data?.code).toBe(existing.code);
		expect(mockStore.storedSignupDetails(VERIFIED_EMAIL)).toBeNull();
	});

	it("still answers the session's age refusal first", async () => {
		const api = await waiting();
		mockStore.state.signupRefused = true;
		const result = await api.open.POST('/api/v1/me/player', { body: {} });
		expect(result.response.status).toBe(422);
		expect(result.error?.errors.map((e) => e.message)).toEqual([
			"This birth year and month can't be used."
		]);
	});
});

describe('the stored details outlive the session, not the account', () => {
	it('are kept through a logout', async () => {
		const api = await start();
		const email = 'kept.logout@example.com';
		await signup(api, email);
		mockStore.logout();
		expect(mockStore.storedSignupDetails(email)).toEqual(STORED);
	});

	it('go with the account', async () => {
		mockStore.deleteAccount(WAITING_EMAIL);
		expect(mockStore.storedSignupDetails(WAITING_EMAIL)).toBeNull();
	});

	it('are in the data export while they wait', async () => {
		const exported = (email: string) => {
			mockStore.state.dataExports = [{ email, key: 'k' }];
			return mockStore.takeDataExport(email, 'k');
		};
		expect(exported(WAITING_EMAIL)?.signup_hold).toMatchObject({
			first_name: expect.any(String),
			created_at: expect.any(String)
		});
		expect(exported(VERIFIED_EMAIL)?.signup_hold).toBeNull();
	});
});

describe('restore', () => {
	it('accepts a snapshot whose accounts have no stored details', () => {
		const saved = JSON.parse(mockStore.snapshot());
		for (const account of saved.accounts) delete account.signupDetails;
		expect(mockStore.restore(JSON.stringify(saved))).toBe(true);
	});

	it('drops a snapshot whose stored details have another shape', () => {
		const saved = JSON.parse(mockStore.snapshot());
		saved.accounts.find((a: { email: string }) => a.email === WAITING_EMAIL).signupDetails = {
			firstName: 'Only'
		};
		expect(mockStore.restore(JSON.stringify(saved))).toBe(false);
	});
});

describe('the unverified fixture', () => {
	it('has no stored details, so the app asks for them', async () => {
		expect(mockStore.storedSignupDetails(UNVERIFIED_EMAIL)).toBeNull();
	});
});
