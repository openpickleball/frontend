/**
 * The mock of `account/email` (issue 357), as allauth's `ManageEmailView` answers with the
 * backend's settings: `ACCOUNT_CHANGE_EMAIL`, a recent reauthentication for a change (backend ADR
 * 0084), the input checked first, the `manage_email` limit, other accounts' addresses accepted
 * (enumeration prevention), and a confirmed change that keeps the other sessions and notifies the
 * old address (backend ADR 0081). Made-up addresses only.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '#lib/api/index.js';
import {
	cancelEmailChange,
	fetchPendingEmail,
	reauthenticate,
	requestEmailChange,
	resendEmailChange,
	verifyEmail
} from './services';
import { MOCK_PASSWORD, TWO_FACTOR_EMAIL, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';

useMockApi();

const NEW = 'new.address@example.net';

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

async function failure(call: Promise<unknown>) {
	return call.then(
		() => {
			throw new Error('expected a failure');
		},
		(error: { status: number; code: string; flows?: { id: string }[] }) => error
	);
}

const lastLink = () => mockStore.state.outbox.filter((m) => m.kind === 'verify_email').at(-1);

describe('account/email', () => {
	it('is a 401 when nobody is signed in', async () => {
		const api = cookieJarApi();
		expect((await failure(fetchPendingEmail({ api }))).status).toBe(401);
		expect((await failure(requestEmailChange(NEW, { api }))).status).toBe(401);
	});

	it('lists no pending address at first', async () => {
		const api = await signedIn();
		expect(await fetchPendingEmail({ api })).toBeNull();
	});

	it('asks for a reauthentication first, and changes nothing without one', async () => {
		const api = await signedIn();
		const error = await failure(requestEmailChange(NEW, { api }));
		expect(error.status).toBe(401);
		expect(error.flows).toEqual([{ id: 'reauthenticate' }]);
		// Signed in still: it is not a sign out.
		expect(await fetchPendingEmail({ api })).toBeNull();
		expect(mockStore.state.outbox).toEqual([]);
	});

	it('checks the address before asking for a reauthentication', async () => {
		const api = await signedIn();
		const bad = await failure(requestEmailChange('not an address', { api }));
		expect(bad.status).toBe(400);
		const same = await failure(requestEmailChange(VERIFIED_EMAIL.toUpperCase(), { api }));
		expect(same).toMatchObject({ status: 400, fields: { email: [expect.any(String)] } });
	});

	it('sends a link to the new address after a reauthentication, and keeps the login', async () => {
		const api = await signedIn();
		await reauthenticate(MOCK_PASSWORD, { api });
		expect(await requestEmailChange(NEW, { api })).toBe(NEW);
		expect(await fetchPendingEmail({ api })).toBe(NEW);
		expect(lastLink()).toMatchObject({ to: NEW });
		expect(mockStore.accountByEmail(VERIFIED_EMAIL)).toBeDefined();
	});

	it('accepts an address another account has, and says nothing of it', async () => {
		const api = await signedIn();
		await reauthenticate(MOCK_PASSWORD, { api });
		expect(await requestEmailChange(TWO_FACTOR_EMAIL, { api })).toBe(TWO_FACTOR_EMAIL);
	});

	it('refuses an account with two-factor, with add_email_blocked', () => {
		const account = mockStore.accountByEmail(TWO_FACTOR_EMAIL);
		expect(account && mockStore.emailAddIssues(account, NEW)).toEqual([
			expect.objectContaining({ code: 'add_email_blocked' })
		]);
	});

	it('replaces an earlier pending address', async () => {
		const api = await signedIn();
		await reauthenticate(MOCK_PASSWORD, { api });
		await requestEmailChange(NEW, { api });
		await requestEmailChange('other.new@example.net', { api });
		expect(await fetchPendingEmail({ api })).toBe('other.new@example.net');
	});

	it('sends the link again without a reauthentication, and 403s when there is none', async () => {
		const api = await signedIn();
		expect(await resendEmailChange(NEW, { api })).toBe(false);
		await reauthenticate(MOCK_PASSWORD, { api });
		await requestEmailChange(NEW, { api });
		// The reauthentication ends: a resend needs none.
		const session = mockStore.state.session;
		if (session) session.reauthAt = null;
		const before = mockStore.state.outbox.length;
		expect(await resendEmailChange(NEW, { api })).toBe(true);
		expect(mockStore.state.outbox.length).toBe(before + 1);
	});

	it('cancels the pending address, after a reauthentication', async () => {
		const api = await signedIn();
		await reauthenticate(MOCK_PASSWORD, { api });
		await requestEmailChange(NEW, { api });
		const session = mockStore.state.session;
		if (session) session.reauthAt = null;
		expect((await failure(cancelEmailChange(NEW, { api }))).status).toBe(401);
		await reauthenticate(MOCK_PASSWORD, { api });
		await cancelEmailChange(NEW, { api });
		expect(await fetchPendingEmail({ api })).toBeNull();
	});

	it('answers 429 past ten calls in a minute', async () => {
		const api = await signedIn();
		for (let i = 0; i < 10; i++) await fetchPendingEmail({ api });
		expect(await failure(fetchPendingEmail({ api }))).toMatchObject({ status: 429 });
	});
});

describe('confirming the new address', () => {
	it('changes the login, keeps this and the other sessions, and notifies the old address', async () => {
		const api = await signedIn();
		await reauthenticate(MOCK_PASSWORD, { api });
		await requestEmailChange(NEW, { api });
		const others = (mockStore.state.otherSessions ?? []).filter((s) => s.email === VERIFIED_EMAIL);
		expect(others.length).toBeGreaterThan(0);
		const key = lastLink()?.key as string;
		const notices = (mockStore.state.notifications ?? []).filter((n) => n.email === VERIFIED_EMAIL);

		expect(await verifyEmail(key, { api })).toBe('signed_in');
		// The account's notifications follow its new login.
		expect((mockStore.state.notifications ?? []).filter((n) => n.email === NEW)).toHaveLength(
			notices.length
		);

		expect(mockStore.accountByEmail(NEW)).toBeDefined();
		expect(mockStore.accountByEmail(VERIFIED_EMAIL)).toBeUndefined();
		expect(mockStore.state.session?.email).toBe(NEW);
		expect((mockStore.state.otherSessions ?? []).filter((s) => s.email === NEW)).toHaveLength(
			others.length
		);
		expect(mockStore.state.outbox.at(-1)).toMatchObject({
			kind: 'email_changed',
			to: VERIFIED_EMAIL,
			key: null
		});
	});
});
