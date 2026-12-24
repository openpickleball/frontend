/**
 * Sign-in with a provider (frontend#765): which providers are offered, the address the player comes
 * back to, finishing the sign-up, and the connected accounts. The round trip's form is in
 * `provider-round-trip.svelte.test.ts`, because it needs a page. Made-up data only.
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { isAppError, type Api, type AppError } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { answerProvider } from '#lib/mocks/providers.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	callbackUrl,
	disconnectAccount,
	endProviderSignup,
	finishProviderSignup,
	knownProviderIds,
	listConnectedAccounts,
	offeredProviders,
	pendingProviderEmail
} from './provider-sign-in';
import { login, reauthenticate, refreshSession, resetBootstrap } from './services';
import { session } from './session.svelte';

useMockApi();

const NEW_EMAIL = 'new.player@example.com';
const dummy = { provider: 'dummy', uid: 'made-up-1', email: NEW_EMAIL, verified: true };
const details = (email = NEW_EMAIL) => ({
	email,
	birth_year: 1990,
	birth_month: 4,
	gender_division: 'womens' as const,
	first_name: 'Rowan',
	last_name: 'Fennimore',
	accepted_terms: true as const,
	accepted_privacy: true as const
});

let api: Api;
beforeEach(() => {
	resetBootstrap();
	session.reset();
	api = cookieJarApi();
	mockStore.state.providers = [{ id: 'dummy', name: 'Dummy' }];
});

async function failure(call: Promise<unknown>): Promise<AppError> {
	try {
		await call;
	} catch (cause) {
		if (isAppError(cause)) return cause;
		throw cause;
	}
	throw new Error('Expected the call to fail.');
}

/** Every request, as "METHOD path". */
function watchRequests(): string[] {
	const seen: string[] = [];
	server.events.on('request:start', ({ request }) => {
		seen.push(`${request.method} ${new URL(request.url).pathname}`);
	});
	return seen;
}

describe('offeredProviders', () => {
	it('gives the providers that both the app knows and the backend redirects to', async () => {
		mockStore.state.providers = [
			{ id: 'dummy', name: 'Dummy' },
			{ id: 'stranger', name: 'Stranger' }
		];
		await expect(offeredProviders({ api, known: ['dummy', 'absent'] })).resolves.toEqual([
			{ id: 'dummy', name: 'Dummy' }
		]);
	});

	it.each([
		['on', [{ id: 'google', name: 'Google' }]],
		['off', []]
	])('offers Google only while the backend has it on: %s', async (_, providers) => {
		mockStore.state.providers = providers;
		await expect(offeredProviders({ api, known: knownProviderIds(false) })).resolves.toEqual(
			providers
		);
	});

	it('makes no call when the app knows none', async () => {
		const seen = watchRequests();
		await expect(offeredProviders({ api, known: [] })).resolves.toEqual([]);
		expect(seen).toEqual([]);
		server.events.removeAllListeners();
	});

	it.each([
		['no socialaccount key, as in production', { data: {} }],
		[
			'a provider with no redirect',
			{
				data: {
					socialaccount: { providers: [{ id: 'dummy', name: 'Dummy', flows: ['provider_token'] }] }
				}
			}
		],
		['another shape', { data: { socialaccount: { providers: [null, { id: 3 }] } } }]
	])('is empty with %s', async (_, body) => {
		server.use(http.get('*/_allauth/browser/v1/config', () => HttpResponse.json(body)));
		await expect(offeredProviders({ api })).resolves.toEqual([]);
	});

	it('throws when the config can not be read', async () => {
		server.use(
			http.get('*/_allauth/browser/v1/config', () => HttpResponse.json({}, { status: 500 }))
		);
		expect((await failure(offeredProviders({ api }))).kind).toBe('server');
	});

	it("knows allauth's dummy only where the mocks are", () => {
		expect(knownProviderIds(true)).toEqual(['google', 'dummy']);
		expect(knownProviderIds(false)).toEqual(['google']);
	});
});

describe('callbackUrl', () => {
	it.each([
		[null, '/account/provider/callback'],
		['/', '/account/provider/callback'],
		['https://elsewhere.example/', '/account/provider/callback'],
		['//elsewhere.example', '/account/provider/callback'],
		['/account/login', '/account/provider/callback'],
		['/matches?show=needs-you', '/account/provider/callback?next=%2Fmatches%3Fshow%3Dneeds-you'],
		['/organizer/invites/abc', '/account/provider/callback?next=%2Forganizer%2Finvites%2Fabc'],
		[
			'/oauth/authorize/?client_id=a&state=b',
			'/account/provider/callback?next=%2Foauth%2Fauthorize%2F%3Fclient_id%3Da%26state%3Db'
		]
	])('takes %s to %s', (next, url) => {
		expect(callbackUrl(next)).toBe(url);
	});
});

describe('finishing a sign-up', () => {
	const start = async (verified = true) => {
		answerProvider(mockStore, { ...dummy, verified });
		await refreshSession({ api });
	};

	it("reads only the provider's email", async () => {
		await start();
		await expect(pendingProviderEmail({ api })).resolves.toEqual({
			email: NEW_EMAIL,
			verified: true
		});
		await start(false);
		await expect(pendingProviderEmail({ api })).resolves.toEqual({
			email: NEW_EMAIL,
			verified: false
		});
	});

	it('is an empty email when the provider gave none, and null with nothing pending', async () => {
		await expect(pendingProviderEmail({ api })).resolves.toBeNull();
		answerProvider(mockStore, { ...dummy, email: '' });
		await expect(pendingProviderEmail({ api })).resolves.toEqual({ email: '', verified: false });
	});

	it('signs in with the verified address, with no passkey offer', async () => {
		await start();
		await expect(finishProviderSignup(details(), { api })).resolves.toMatchObject({
			status: 'signed_in'
		});
		expect(session.isSignedIn).toBe(true);
		expect(session.passwordless).toBe(true);
		expect(session.passkeyOffer).toBe(false);
	});

	it('asks to verify another address, and keeps it for the page', async () => {
		await start();
		const state = await finishProviderSignup(details('other@example.com'), { api });
		expect(state.status).toBe('pending_verification');
		expect(session.email).toBe('other@example.com');
	});

	it('says that the sign-up is gone', async () => {
		expect((await failure(finishProviderSignup(details(), { api }))).code).toBe('signup_gone');
	});

	it('ends it on the backend, and only then here', async () => {
		await start();
		server.use(http.delete('*/_allauth/browser/v1/auth/session', () => HttpResponse.error()));
		expect((await failure(endProviderSignup({ api }))).kind).toBe('network');
		expect(session.providerSignup).not.toBeNull();
		server.resetHandlers();
		await endProviderSignup({ api });
		expect(session.providerSignup).toBeNull();
		await expect(pendingProviderEmail({ api })).resolves.toBeNull();
	});
});

describe('the connected accounts', () => {
	beforeEach(async () => {
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		const account = mockStore.accountByEmail(VERIFIED_EMAIL);
		if (account) {
			account.providers = [
				{ provider: 'dummy', uid: 'made-up-1', connectedAt: 0 },
				{ provider: 'dummy', uid: 'made-up-2', connectedAt: 0 }
			];
		}
	});

	it('leaves out the name the provider has for the person', async () => {
		await expect(listConnectedAccounts({ api })).resolves.toEqual([
			{ uid: 'made-up-1', provider: { id: 'dummy', name: 'Dummy' } },
			{ uid: 'made-up-2', provider: { id: 'dummy', name: 'Dummy' } }
		]);
	});

	it('disconnects one and gives those left', async () => {
		await reauthenticate(MOCK_PASSWORD, { api });
		const [first] = await listConnectedAccounts({ api });
		await expect(disconnectAccount(first, { api })).resolves.toMatchObject([{ uid: 'made-up-2' }]);
	});

	it('is a server error for another shape', async () => {
		server.use(
			http.get('*/_allauth/browser/v1/account/providers', () =>
				HttpResponse.json({ data: [{ uid: 1 }] })
			)
		);
		expect((await failure(listConnectedAccounts({ api }))).kind).toBe('server');
	});
});
