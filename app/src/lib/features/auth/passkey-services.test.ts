/**
 * Passkeys in the session and the auth services (frontend#440): passkey login, the passkey at the
 * two-factor stage and for reauthentication, two-factor counting a passkey, and the offer after a
 * sign-in. Against the mocks, with a fake passkey sheet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAppError, type Api } from '#lib/api/index.js';
import {
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	PASSKEY_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { session } from './session.svelte';
import {
	authenticateMfa,
	authenticateWithPasskey,
	checkMfaEnrolled,
	loadAccountState,
	login,
	loginWithPasskey,
	logout,
	reauthenticateWithPasskey,
	resetBootstrap
} from './services';
import { stubPasskeys, type FakeSheet } from './testing/fake-passkeys';

useMockApi();

let api: Api;
let sheet: FakeSheet;

/** Give an account a passkey with this credential id, as if it had added one. */
function givePasskey(email: string, credentialId = 'made-up-credential') {
	const account = mockStore.accountByEmail(email);
	if (!account) throw new Error(`No mock account ${email}`);
	mockStore.addPasskey(account, 'Made-up phone', credentialId);
}

beforeEach(() => {
	api = cookieJarApi();
	resetBootstrap();
	session.reset();
	sheet = { id: 'made-up-credential' };
	stubPasskeys(() => sheet);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('loginWithPasskey', () => {
	it('signs in with the passkey alone, and reads that it has one', async () => {
		givePasskey(PASSKEY_EMAIL);
		const state = await loginWithPasskey({ api });
		expect(state).toEqual({ status: 'signed_in', email: PASSKEY_EMAIL });
		expect(session.isSignedIn).toBe(true);
		await loadAccountState({ api });
		expect(session.passkeys).toBe(1);
		expect(session.mfaEnrolled).toBe(true);
	});

	it('never offers a passkey after a passkey sign-in', async () => {
		givePasskey(PASSKEY_EMAIL);
		await loginWithPasskey({ api });
		expect(session.passkeyOffer).toBe(false);
	});

	it("refuses a passkey the backend doesn't know with incorrect_code", async () => {
		sheet = { id: 'nobody-has-this' };
		const error = await loginWithPasskey({ api }).catch((cause: unknown) => cause);
		expect(isAppError(error) && error.code).toBe('incorrect_code');
		expect(session.isSignedIn).toBe(false);
	});

	it("throws the browser's DOMException when the player cancels, and changes nothing", async () => {
		sheet = { error: 'NotAllowedError' };
		const error = await loginWithPasskey({ api }).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(DOMException);
		expect(session.status).toBe('unknown');
	});
});

describe('the two-factor stage with a passkey', () => {
	it('lists webauthn in the pending types of a passkey account', async () => {
		givePasskey(PASSKEY_EMAIL);
		const state = await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(state).toEqual({ status: 'pending_mfa', types: ['recovery_codes', 'webauthn'] });
		expect(session.mfaTypes).toEqual(['recovery_codes', 'webauthn']);
	});

	it('signs in with the passkey at the two-factor stage, and reads both methods', async () => {
		givePasskey(TWO_FACTOR_EMAIL);
		await login({ email: TWO_FACTOR_EMAIL, password: MOCK_PASSWORD }, { api });
		const state = await authenticateWithPasskey({ api });
		expect(state).toEqual({ status: 'signed_in', email: TWO_FACTOR_EMAIL });
		await loadAccountState({ api });
		expect(session.passkeys).toBe(1);
		expect(session.totp).toBe(true);
	});

	it('keeps the stage on a wrong passkey', async () => {
		givePasskey(PASSKEY_EMAIL);
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		sheet = { id: 'another-credential' };
		const error = await authenticateWithPasskey({ api }).catch((cause: unknown) => cause);
		expect(isAppError(error) && error.code).toBe('incorrect_code');
		expect(session.status).toBe('pending_mfa');
	});

	it('says the stage ran out when no login is waiting any more', async () => {
		givePasskey(PASSKEY_EMAIL);
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		mockStore.logout();
		await expect(authenticateWithPasskey({ api })).rejects.toSatisfy(isAppError);
		expect(session.status).toBe('signed_out');
		expect(session.mfaTimedOut).toBe(true);
	});
});

describe('reauthenticateWithPasskey', () => {
	it('confirms it is the player, so a passkey change goes through', async () => {
		givePasskey(PASSKEY_EMAIL);
		await loginWithPasskey({ api });
		await reauthenticateWithPasskey({ api });
		const options = await api.allauth.GET('/_allauth/{client}/v1/account/authenticators/webauthn', {
			params: { path: { client: 'browser' } }
		});
		expect(options.response.status).toBe(200);
	});
});

describe('the passkey offer', () => {
	it('is set by a password sign-in', async () => {
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(session.passkeyOffer).toBe(true);
		await loadAccountState({ api });
		expect(session.passkeys).toBe(0);
		expect(session.mfaEnrolled).toBe(false);
	});

	it('is set by a code at the two-factor stage', async () => {
		await login({ email: TWO_FACTOR_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(session.passkeyOffer).toBe(false);
		await authenticateMfa(MOCK_TOTP_CODE, { api });
		expect(session.passkeyOffer).toBe(true);
	});

	it('is cleared, with what is known of the passkeys, by a sign out', async () => {
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		await loadAccountState({ api });
		await logout({ api });
		expect(session.passkeyOffer).toBe(false);
		expect(session.passkeys).toBeNull();
		expect(session.totp).toBeNull();
	});

	it('is cleared when another account signs in', () => {
		session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
		session.passkeyOffer = true;
		session.passkeys = 0;
		session.apply({ status: 'signed_in', email: PASSKEY_EMAIL });
		expect(session.passkeyOffer).toBe(false);
		expect(session.passkeys).toBeNull();
	});

	it('is cleared by an expiry', () => {
		session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
		session.passkeyOffer = true;
		session.expire(session.mark());
		expect(session.passkeyOffer).toBe(false);
	});
});

describe('two-factor counts a passkey', () => {
	it('reads two-factor as on for an account with only a passkey', async () => {
		givePasskey(PASSKEY_EMAIL);
		await loginWithPasskey({ api });
		session.mfaEnrolled = null;
		expect(await checkMfaEnrolled({ api })).toBe(true);
		expect(session.passkeys).toBe(1);
		expect(session.totp).toBe(false);
	});
});
