/**
 * "Use another way to sign in" ends the session, and another tab may have signed in with it
 * meanwhile (review finding 2, frontend#765). Made-up data only.
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { answerProvider } from '#lib/mocks/providers.js';
import { mockStore } from '#lib/mocks/store.js';
import { endProviderSignup } from './provider-sign-in';
import { login, refreshSession, resetBootstrap } from './services';
import { session } from './session.svelte';

useMockApi();

const waiting = { status: 'signed_out', providerSignup: { id: 'dummy', name: 'Dummy' } } as const;
const SESSION = '*/_allauth/browser/v1/auth/session';

let api: Api;
let deletes: number;
beforeEach(() => {
	resetBootstrap();
	session.reset();
	api = cookieJarApi();
	mockStore.state.providers = [{ id: 'dummy', name: 'Dummy' }];
	deletes = 0;
	server.events.on('request:start', ({ request }) => {
		if (request.method === 'DELETE') deletes++;
	});
});

it('leaves an account signed in that another tab signed in to, and follows it', async () => {
	await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
	// This tab still shows the sign-up that waited.
	session.apply(waiting);
	await endProviderSignup({ api });
	expect(deletes).toBe(0);
	expect(session.isSignedIn).toBe(true);
	expect((await refreshSession({ api })).status).toBe('signed_in');
});

it('sends nothing when it can not read who is signed in', async () => {
	answerProvider(mockStore, {
		provider: 'dummy',
		uid: 'made-up-1',
		email: 'new.player@example.com',
		verified: true
	});
	await refreshSession({ api });
	server.use(http.get(SESSION, () => HttpResponse.error()));
	await expect(endProviderSignup({ api })).rejects.toMatchObject({ kind: 'network' });
	expect(deletes).toBe(0);
	expect(session.providerSignup).not.toBeNull();
});
