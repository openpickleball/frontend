/**
 * The mock's passkey rules, through the real client, following the backend's
 * `apps/accounts/mfa_views.py`, `apps/accounts/passkeys.py` and ADR 0056: the session rule and a
 * recent reauthentication before any input, a one-time challenge for the page's origin, passkeys
 * named by opaque ids, passkey login, the two-factor stage and reauthentication with a passkey,
 * and 409 `last_mfa_admin`. The mock checks no signature: a credential is accepted when its id is
 * one it stored and its client data carries the challenge it issued and the page's origin.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, createApi, type AllauthComponents } from '../api';
import {
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PASSKEY_EMAIL,
	TWO_FACTOR_EMAIL
} from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const BASE = 'http://localhost';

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

const base64url = (text: string) =>
	btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** The schema gives the credential JSON no shape. */
type WebAuthnCredential = AllauthComponents['schemas']['WebAuthnCredential'];

/** A made-up credential's JSON, as `toJSON()` gives it, for this challenge and origin. */
function credential(
	id: string,
	challenge: string,
	{ type = 'webauthn.get', origin = BASE }: { type?: string; origin?: string } = {}
): WebAuthnCredential {
	const json = {
		id,
		rawId: id,
		type: 'public-key',
		response: {
			clientDataJSON: base64url(JSON.stringify({ type, challenge, origin })),
			authenticatorData: 'AAAA',
			signature: 'AAAA'
		},
		clientExtensionResults: {}
	};
	return json as unknown as WebAuthnCredential;
}

type FlowBody = { data?: { flows?: { id: string; is_pending?: boolean; types?: string[] }[] } };
const flowsOf = (body: unknown) => (body as FlowBody).data?.flows ?? [];
const flowIds = (body: unknown) => flowsOf(body).map((flow) => flow.id);

const login = (api: Api, email: string) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});

const logout = (api: Api) =>
	api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });

const reauthenticate = (api: Api) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
		params: allauthParams,
		body: { password: MOCK_PASSWORD }
	});

const PASSKEYS = '/_allauth/{client}/v1/account/authenticators/webauthn' as const;

type Options = { data: { creation_options?: { publicKey: PublicKeyJson } } };
type PublicKeyJson = {
	challenge: string;
	rp?: { id: string };
	authenticatorSelection?: { residentKey?: string };
};
type RequestOptions = { data: { request_options: { publicKey: PublicKeyJson } } };

async function creationChallenge(api: Api): Promise<string> {
	const result = await api.allauth.GET(PASSKEYS, {
		params: { ...allauthParams, query: { passwordless: true } }
	});
	expect(result.response.status).toBe(200);
	return (result.data as unknown as Options).data.creation_options?.publicKey.challenge ?? '';
}

/** Add a passkey with this credential id. Resolves to the answer. */
async function addPasskey(api: Api, id: string, name = 'Made-up phone') {
	const challenge = await creationChallenge(api);
	return api.allauth.POST(PASSKEYS, {
		params: allauthParams,
		body: { name, credential: credential(id, challenge, { type: 'webauthn.create' }) }
	});
}

/** Sign in with the password, reauthenticate and add a passkey. Resolves to its public id. */
async function withPasskey(
	api: Api,
	email = PASSKEY_EMAIL,
	id = 'made-up-credential'
): Promise<string> {
	await login(api, email);
	if (email === TWO_FACTOR_EMAIL) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	await reauthenticate(api);
	const added = await addPasskey(api, id);
	expect(added.response.status).toBe(200);
	return added.data?.data.id ?? '';
}

async function requestChallenge(
	api: Api,
	path:
		| '/_allauth/{client}/v1/auth/webauthn/login'
		| '/_allauth/{client}/v1/auth/webauthn/authenticate'
		| '/_allauth/{client}/v1/auth/webauthn/reauthenticate'
): Promise<string> {
	const result = await api.allauth.GET(path, { params: allauthParams });
	expect(result.response.status).toBe(200);
	return (result.data as unknown as RequestOptions).data.request_options.publicKey.challenge;
}

describe('adding a passkey', () => {
	it('lists the made-up passkey account with no passkey yet', () => {
		const account = mockStore.accountByEmail(PASSKEY_EMAIL);
		expect(account?.verified).toBe(true);
		expect(account?.passkeys ?? []).toEqual([]);
	});

	it('refuses creation options to a signed-out session', async () => {
		const api = browser();
		const result = await api.allauth.GET(PASSKEYS, { params: allauthParams });
		expect(result.response.status).toBe(401);
	});

	it('asks for a recent reauthentication before it gives creation options', async () => {
		const api = browser();
		await login(api, PASSKEY_EMAIL);
		const result = await api.allauth.GET(PASSKEYS, { params: allauthParams });
		expect(result.response.status).toBe(401);
		expect(flowIds(result.error)).toEqual(['reauthenticate']);
	});

	it('gives options for a discoverable passkey on the page host', async () => {
		const api = browser();
		await login(api, PASSKEY_EMAIL);
		await reauthenticate(api);
		const result = await api.allauth.GET(PASSKEYS, {
			params: { ...allauthParams, query: { passwordless: true } }
		});
		const publicKey = (result.data as unknown as Options).data.creation_options?.publicKey;
		expect(publicKey?.rp?.id).toBe('localhost');
		expect(publicKey?.authenticatorSelection?.residentKey).toBe('required');
		expect(publicKey?.challenge).toMatch(/^[\w-]+$/);
	});

	it('adds a passkey, makes recovery codes and lists it by an opaque id', async () => {
		const api = browser();
		await login(api, PASSKEY_EMAIL);
		await reauthenticate(api);
		const added = await addPasskey(api, 'made-up-credential');
		expect(added.response.status).toBe(200);
		expect(added.data?.meta.recovery_codes_generated).toBe(true);
		expect(added.data?.data).toMatchObject({ type: 'webauthn', name: 'Made-up phone' });
		expect(added.data?.data.id).not.toBe('made-up-credential');
		const list = await api.allauth.GET('/_allauth/{client}/v1/account/authenticators', {
			params: allauthParams
		});
		expect(list.data?.data.map((item) => item.type)).toEqual(['recovery_codes', 'webauthn']);
		expect(list.data?.data[1]).toMatchObject({
			id: added.data?.data.id,
			name: 'Made-up phone',
			last_used_at: null
		});
	});

	it('refuses a credential with another challenge, another origin, or a used challenge', async () => {
		const api = browser();
		await login(api, PASSKEY_EMAIL);
		await reauthenticate(api);
		const create = { type: 'webauthn.create' };
		await creationChallenge(api);
		const wrong = await api.allauth.POST(PASSKEYS, {
			params: allauthParams,
			body: { credential: credential('made-up', 'not-the-challenge', create) }
		});
		expect(wrong.response.status).toBe(400);
		expect(wrong.error).toMatchObject({ errors: [{ code: 'incorrect_code' }] });
		const challenge = await creationChallenge(api);
		const elsewhere = await api.allauth.POST(PASSKEYS, {
			params: allauthParams,
			body: {
				credential: credential('made-up', challenge, { ...create, origin: 'https://example.com' })
			}
		});
		expect(elsewhere.response.status).toBe(400);
		// The challenge was used by the refusal: it works once.
		const again = await api.allauth.POST(PASSKEYS, {
			params: allauthParams,
			body: { credential: credential('made-up', challenge, create) }
		});
		expect(again.response.status).toBe(400);
		expect(mockStore.accountByEmail(PASSKEY_EMAIL)?.passkeys ?? []).toEqual([]);
	});

	it('refuses a name over 100 characters', async () => {
		const api = browser();
		await login(api, PASSKEY_EMAIL);
		await reauthenticate(api);
		const added = await addPasskey(api, 'made-up', 'x'.repeat(101));
		expect(added.response.status).toBe(400);
		expect(added.error).toMatchObject({ errors: [{ param: 'name' }] });
	});
});

describe('signing in with a passkey', () => {
	it('signs in with the passkey alone', async () => {
		const api = browser();
		await withPasskey(api);
		await logout(api);
		const challenge = await requestChallenge(api, '/_allauth/{client}/v1/auth/webauthn/login');
		const result = await api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/login', {
			params: allauthParams,
			body: { credential: credential('made-up-credential', challenge) }
		});
		expect(result.response.status).toBe(200);
		expect(result.data?.data.user.email).toBe(PASSKEY_EMAIL);
		// A passkey login passed two-factor: the OPEN API answers.
		expect((await api.open.GET('/api/v1/accounts/me')).response.status).toBe(200);
		const passkey = mockStore.accountByEmail(PASSKEY_EMAIL)?.passkeys?.[0];
		expect(passkey?.lastUsedAt).not.toBeNull();
	});

	it('refuses an unknown passkey with incorrect_code', async () => {
		const api = browser();
		const challenge = await requestChallenge(api, '/_allauth/{client}/v1/auth/webauthn/login');
		const result = await api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/login', {
			params: allauthParams,
			body: { credential: credential('nobody-has-this', challenge) }
		});
		expect(result.response.status).toBe(400);
		expect(result.error).toMatchObject({ errors: [{ code: 'incorrect_code' }] });
	});

	it('stops a password login at the two-factor step, offering the passkey', async () => {
		const api = browser();
		await withPasskey(api);
		await logout(api);
		const result = await login(api, PASSKEY_EMAIL);
		expect(result.response.status).toBe(401);
		expect(flowsOf(result.error)).toContainEqual({
			id: 'mfa_authenticate',
			is_pending: true,
			types: ['recovery_codes', 'webauthn']
		});
		const challenge = await requestChallenge(
			api,
			'/_allauth/{client}/v1/auth/webauthn/authenticate'
		);
		const done = await api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/authenticate', {
			params: allauthParams,
			body: { credential: credential('made-up-credential', challenge) }
		});
		expect(done.response.status).toBe(200);
		expect(done.data?.data.user.email).toBe(PASSKEY_EMAIL);
	});

	it('lists every method of an account with TOTP and a passkey at the two-factor step', async () => {
		const api = browser();
		await withPasskey(api, TWO_FACTOR_EMAIL);
		await logout(api);
		const result = await login(api, TWO_FACTOR_EMAIL);
		expect(flowsOf(result.error)).toContainEqual({
			id: 'mfa_authenticate',
			is_pending: true,
			types: ['totp', 'recovery_codes', 'webauthn']
		});
	});
});

describe('reauthenticating with a passkey', () => {
	it('offers the passkey in the code flow, and counts it as recent', async () => {
		const api = browser();
		await withPasskey(api);
		await logout(api);
		const challenge = await requestChallenge(api, '/_allauth/{client}/v1/auth/webauthn/login');
		await api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/login', {
			params: allauthParams,
			body: { credential: credential('made-up-credential', challenge) }
		});
		const refused = await api.allauth.GET(PASSKEYS, { params: allauthParams });
		expect(refused.response.status).toBe(401);
		expect(flowsOf(refused.error)).toContainEqual({
			id: 'mfa_reauthenticate',
			types: ['recovery_codes', 'webauthn']
		});
		const again = await requestChallenge(api, '/_allauth/{client}/v1/auth/webauthn/reauthenticate');
		const reauth = await api.allauth.POST('/_allauth/{client}/v1/auth/webauthn/reauthenticate', {
			params: allauthParams,
			body: { credential: credential('made-up-credential', again) }
		});
		expect(reauth.response.status).toBe(200);
		expect((await api.allauth.GET(PASSKEYS, { params: allauthParams })).response.status).toBe(200);
	});
});

describe('renaming and removing', () => {
	it('renames a passkey by its id, and refuses an unknown id', async () => {
		const api = browser();
		const id = await withPasskey(api);
		const renamed = await api.allauth.PUT(PASSKEYS, {
			params: allauthParams,
			body: { id, name: 'Made-up laptop' }
		});
		expect(renamed.response.status).toBe(200);
		expect(renamed.data?.data.name).toBe('Made-up laptop');
		const unknown = await api.allauth.PUT(PASSKEYS, {
			params: allauthParams,
			body: { id: 'not-a-passkey', name: 'x' }
		});
		expect(unknown.response.status).toBe(400);
		expect(unknown.error).toMatchObject({
			errors: [{ message: 'Select passkeys from your passkey list.' }]
		});
	});

	it('removes the last passkey and its recovery codes, and the password signs in alone', async () => {
		const api = browser();
		const id = await withPasskey(api);
		const removed = await api.allauth.DELETE(PASSKEYS, {
			params: allauthParams,
			body: { authenticators: [id] }
		});
		expect(removed.response.status).toBe(200);
		const account = mockStore.accountByEmail(PASSKEY_EMAIL);
		expect(account?.passkeys ?? []).toEqual([]);
		expect(account?.recoveryCodes).toBeUndefined();
		await logout(api);
		expect((await login(api, PASSKEY_EMAIL)).response.status).toBe(200);
	});

	it('refuses to remove the last method of the last organizer admin with two-factor', async () => {
		const api = browser();
		const id = await withPasskey(api, ORGANIZER_EMAIL);
		const removed = await api.allauth.DELETE(PASSKEYS, {
			params: allauthParams,
			body: { authenticators: [id] }
		});
		expect(removed.response.status).toBe(409);
		expect(removed.error).toMatchObject({ errors: [{ code: 'last_mfa_admin' }] });
		expect(mockStore.accountByEmail(ORGANIZER_EMAIL)?.passkeys).toHaveLength(1);
	});
});
