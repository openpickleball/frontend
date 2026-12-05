/**
 * Two-factor is on with an authenticator app or a passkey (backend ADR 0056). The two-factor
 * services keep `session.mfaEnrolled`, `session.totp` and `session.passkeys` to that meaning.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { MOCK_PASSWORD, PASSKEY_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { login, resetBootstrap } from './services';
import { session } from './session.svelte';
import { deactivateTotp, getTotpSetup, listAuthenticators } from './two-factor';

useMockApi();

const BASE = 'http://localhost/_allauth/browser/v1/account/authenticators';

const setupKey = () =>
	HttpResponse.json(
		{ status: 404, meta: { secret: 'ABCDEFGH', totp_url: 'otpauth://totp/x?secret=ABCDEFGH' } },
		{ status: 404 }
	);

beforeEach(() => {
	resetBootstrap();
	session.reset();
});

afterEach(() => session.reset());

describe('getTotpSetup with passkeys', () => {
	beforeEach(() => {
		server.use(http.get(`${BASE}/totp`, setupKey));
		session.apply({ status: 'signed_in', email: PASSKEY_EMAIL });
	});

	it('keeps two-factor on when TOTP is off but the account has a passkey', async () => {
		session.passkeys = 1;
		session.mfaEnrolled = true;
		await getTotpSetup({ api: createApi({ baseUrl: 'http://localhost' }) });
		expect(session.mfaEnrolled).toBe(true);
		expect(session.totp).toBe(false);
	});

	it('leaves two-factor as it was while the passkeys are unknown', async () => {
		session.mfaEnrolled = true;
		await getTotpSetup({ api: createApi({ baseUrl: 'http://localhost' }) });
		expect(session.mfaEnrolled).toBe(true);
	});

	it('says off when the account has no passkey either', async () => {
		session.passkeys = 0;
		session.mfaEnrolled = true;
		await getTotpSetup({ api: createApi({ baseUrl: 'http://localhost' }) });
		expect(session.mfaEnrolled).toBe(false);
	});
});

describe('listAuthenticators with passkeys', () => {
	it('lists each passkey by its id, and counts two-factor as on', async () => {
		const account = mockStore.accountByEmail(PASSKEY_EMAIL);
		if (!account) throw new Error('No passkey account');
		mockStore.addPasskey(account, 'Made-up phone', 'made-up-credential');
		const api = cookieJarApi();
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		// The password alone stops at the two-factor step: pass it as the mock's session would.
		const stored = mockStore.state.session;
		if (stored) {
			stored.stage = null;
			stored.mfaAt = Date.now() / 1000;
		}
		session.apply({ status: 'signed_in', email: PASSKEY_EMAIL });
		const list = await listAuthenticators({ api });
		expect(list.totp).toBeNull();
		expect(list.passkeys).toEqual([
			{
				id: expect.stringMatching(/^pk/),
				name: 'Made-up phone',
				createdAt: expect.any(Date),
				lastUsedAt: null
			}
		]);
		expect(session.passkeys).toBe(1);
		expect(session.totp).toBe(false);
		expect(session.mfaEnrolled).toBe(true);
	});
});

describe('deactivateTotp with a passkey', () => {
	it('keeps two-factor on', async () => {
		server.use(http.delete(`${BASE}/totp`, () => HttpResponse.json({ status: 200 })));
		session.apply({ status: 'signed_in', email: PASSKEY_EMAIL });
		session.passkeys = 2;
		session.totp = true;
		session.mfaEnrolled = true;
		await deactivateTotp({ api: createApi({ baseUrl: 'http://localhost' }) });
		expect(session.totp).toBe(false);
		expect(session.mfaEnrolled).toBe(true);
	});
});
