/**
 * Managing passkeys (frontend#440): add, rename and remove, each through `withReauth`, keeping
 * `session.passkeys` and `session.mfaEnrolled` current. Against the mocks, with a fake passkey
 * sheet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAppError, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, PASSKEY_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { addPasskey, removePasskey, renamePasskey } from './passkeys';
import { reauthPrompt } from './reauth.svelte';
import { login, reauthenticate, resetBootstrap } from './services';
import { session } from './session.svelte';
import { stubPasskeys, type FakeSheet } from './testing/fake-passkeys';

useMockApi();

let api: Api;
let sheet: FakeSheet;

/** Sign in with the password and confirm it is the player, so no prompt opens. */
async function signedInRecently(email = PASSKEY_EMAIL) {
	await login({ email, password: MOCK_PASSWORD }, { api });
	await reauthenticate(MOCK_PASSWORD, { api });
}

const passkeysOf = (email = PASSKEY_EMAIL) => mockStore.accountByEmail(email)?.passkeys ?? [];

beforeEach(() => {
	api = cookieJarApi();
	resetBootstrap();
	session.reset();
	sheet = { id: 'made-up-credential' };
	stubPasskeys(() => sheet);
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('addPasskey', () => {
	it('adds a discoverable passkey and shows the recovery codes the backend made', async () => {
		await signedInRecently();
		session.passkeyOffer = true;
		const added = await addPasskey('Made-up phone', { api });
		expect(added.codes).toHaveLength(10);
		expect(passkeysOf()).toEqual([expect.objectContaining({ name: 'Made-up phone' })]);
		expect(session.passkeys).toBe(1);
		expect(session.mfaEnrolled).toBe(true);
		expect(session.passkeyOffer).toBe(false);
	});

	it('shows no codes when the account already had them', async () => {
		await signedInRecently();
		await addPasskey('', { api });
		sheet = { id: 'another-credential' };
		const second = await addPasskey('', { api });
		expect(second.codes).toBeNull();
		expect(session.passkeys).toBe(2);
	});

	it('asks the player to confirm first, then adds', async () => {
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		const adding = addPasskey('', { api });
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['password']));
		await reauthenticate(MOCK_PASSWORD, { api });
		reauthPrompt.settle(true);
		await adding;
		expect(passkeysOf()).toHaveLength(1);
	});

	it("throws the browser's DOMException on a cancel, and adds nothing", async () => {
		await signedInRecently();
		session.passkeys = 0;
		sheet = { error: 'NotAllowedError' };
		const error = await addPasskey('', { api }).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(DOMException);
		expect(passkeysOf()).toEqual([]);
		expect(session.passkeys).toBe(0);
	});
});

describe('renamePasskey', () => {
	it('renames a passkey by its id', async () => {
		await signedInRecently();
		await addPasskey('Made-up phone', { api });
		const [passkey] = passkeysOf();
		await renamePasskey(passkey.id, 'Made-up laptop', { api });
		expect(passkeysOf()[0].name).toBe('Made-up laptop');
	});
});

describe('removePasskey', () => {
	it('removes the last passkey, and two-factor is off', async () => {
		await signedInRecently();
		await addPasskey('', { api });
		const [passkey] = passkeysOf();
		session.totp = false;
		await removePasskey(passkey.id, { api });
		expect(passkeysOf()).toEqual([]);
		expect(session.passkeys).toBe(0);
		expect(session.mfaEnrolled).toBe(false);
	});

	it("shows the backend's 409 last_mfa_admin and keeps the passkey", async () => {
		await signedInRecently(ORGANIZER_EMAIL);
		await addPasskey('', { api });
		const [passkey] = passkeysOf(ORGANIZER_EMAIL);
		const error = await removePasskey(passkey.id, { api }).catch((cause: unknown) => cause);
		expect(isAppError(error) && error.code).toBe('last_mfa_admin');
		expect(isAppError(error) && error.message).toContain('last admin');
		expect(passkeysOf(ORGANIZER_EMAIL)).toHaveLength(1);
		expect(session.passkeys).toBe(1);
		expect(session.mfaEnrolled).toBe(true);
	});
});
