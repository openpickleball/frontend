/**
 * Review round 1 of frontend#440, against the mocks with a fake passkey sheet: the passkey at an
 * ended two-factor stage (C1), one ceremony per reauthentication retry (C2), the offer after a
 * passkey is known (C3), counts re-read rather than guessed (C7), another account signing in
 * mid-call (C8), and the account state read after an add (C16).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAppError, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, PASSKEY_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { addPasskey, removePasskey } from './passkeys';
import { reauthPrompt } from './reauth.svelte';
import {
	authenticateWithPasskey,
	loadAccountState,
	login,
	reauthenticate,
	reauthenticateWithPasskey,
	resetBootstrap
} from './services';
import { session } from './session.svelte';
import { stubPasskeys, type FakeSheet } from './testing/fake-passkeys';

useMockApi();

let api: Api;
let sheets: FakeSheet[];
let spies: ReturnType<typeof stubPasskeys>;

const accountOf = (email: string) => {
	const account = mockStore.accountByEmail(email);
	if (!account) throw new Error(`No mock account ${email}`);
	return account;
};
const passkeysOf = (email = PASSKEY_EMAIL) => accountOf(email).passkeys ?? [];

beforeEach(() => {
	api = cookieJarApi();
	resetBootstrap();
	session.reset();
	sheets = [];
	spies = stubPasskeys(() => sheets.shift() ?? { id: 'made-up-credential' });
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** Sign in with the password, then with the passkey `credentialId` at the two-factor stage. */
async function signInWithPasskeyStage(email: string, credentialId: string) {
	await login({ email, password: MOCK_PASSWORD }, { api });
	sheets.push({ id: credentialId });
	await authenticateWithPasskey({ api });
}

describe('C1: the passkey at a two-factor stage that ended', () => {
	it('takes the session as it is, says the stage timed out, and opens no sheet', async () => {
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up phone', 'made-up-credential');
		const state = await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(state.status).toBe('pending_mfa');
		// The stage ends elsewhere: another tab started over, or it timed out.
		mockStore.logout();
		const error = await authenticateWithPasskey({ api }).catch((cause: unknown) => cause);
		expect(isAppError(error)).toBe(true);
		expect(session.mfaTimedOut).toBe(true);
		expect(session.status).toBe('signed_out');
		expect(spies.get).not.toHaveBeenCalled();
	});
});

describe('C2: a reauthentication between the options and the add', () => {
	it('starts a new ceremony after the player confirms with a passkey', async () => {
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up phone', 'old-credential');
		await signInWithPasskeyStage(PASSKEY_EMAIL, 'old-credential');
		await reauthenticate(MOCK_PASSWORD, { api });
		// The first create: the reauthentication lapses while the sheet is open.
		spies.create.mockImplementationOnce(async (options: { publicKey: unknown }) => {
			mockStore.ageSteps();
			sheets.unshift({ id: 'first-try' });
			return (spies.get.getMockImplementation() as ((o: unknown) => unknown) | undefined)?.(
				options
			);
		});
		const adding = addPasskey('Made-up laptop', { api });
		await vi.waitFor(() => expect(reauthPrompt.request?.methods[0]).toBe('passkey'));
		sheets.push({ id: 'old-credential' });
		await reauthenticateWithPasskey({ api });
		reauthPrompt.settle(true);
		sheets.push({ id: 'new-credential' });
		await adding;
		expect(passkeysOf().map((p) => p.credentialId)).toEqual(['old-credential', 'new-credential']);
		expect(spies.create).toHaveBeenCalledTimes(2);
	});
});

describe('C3: the offer once the account is known to have a passkey', () => {
	it('is cleared when the account state shows a passkey, and stays cleared after a remove', async () => {
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up phone', 'made-up-credential');
		await signInWithPasskeyStage(PASSKEY_EMAIL, 'made-up-credential');
		await loadAccountState({ api });
		expect(session.passkeys).toBe(1);
		expect(session.passkeyOffer).toBe(false);
		await reauthenticate(MOCK_PASSWORD, { api });
		session.passkeyOffer = true;
		await removePasskey(passkeysOf()[0].id, { api });
		expect(session.passkeys).toBe(0);
		expect(session.passkeyOffer).toBe(false);
	});
});

describe('C7: counts after an add or a remove come from the backend', () => {
	it('reads the real counts when the session did not know them', async () => {
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up phone', 'one');
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up tablet', 'two');
		await signInWithPasskeyStage(PASSKEY_EMAIL, 'one');
		await reauthenticate(MOCK_PASSWORD, { api });
		await loadAccountState({ api });
		session.passkeys = null;
		session.totp = null;
		session.mfaEnrolled = null;
		await removePasskey(passkeysOf()[1].id, { api });
		expect(session.passkeys).toBe(1);
		expect(session.mfaEnrolled).toBe(true);
		session.passkeys = null;
		sheets.push({ id: 'three' });
		await addPasskey('Made-up laptop', { api });
		expect(session.passkeys).toBe(2);
		expect(session.mfaEnrolled).toBe(true);
	});
});

describe('C8: another account signs in while a passkey call waits', () => {
	it('writes nothing to the other account', async () => {
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up phone', 'one');
		mockStore.addPasskey(accountOf(PASSKEY_EMAIL), 'Made-up tablet', 'two');
		await signInWithPasskeyStage(PASSKEY_EMAIL, 'one');
		await reauthenticate(MOCK_PASSWORD, { api });
		await loadAccountState({ api });
		const remove = api.allauth.DELETE.bind(api.allauth);
		api.allauth.DELETE = (async (...args: Parameters<typeof remove>) => {
			const result = await remove(...args);
			session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
			return result;
		}) as typeof api.allauth.DELETE;
		const revision = session.mfaRevision;
		await removePasskey(passkeysOf()[1].id, { api }).catch(() => undefined);
		expect(session.email).toBe('someone-else@example.com');
		expect(session.passkeys).toBeNull();
		expect(session.mfaEnrolled).toBeNull();
		expect(session.mfaRevision).toBe(revision + 1);
	});
});

describe('C16: an add reads the account state again, as turning on the app does', () => {
	it('knows the methods and the memberships from the backend afterwards', async () => {
		await login({ email: ORGANIZER_EMAIL, password: MOCK_PASSWORD }, { api });
		await reauthenticate(MOCK_PASSWORD, { api });
		await loadAccountState({ api });
		session.totp = null;
		session.organizers = null;
		await addPasskey('Made-up phone', { api });
		expect(session.totp).toBe(false);
		expect((session.organizers as unknown[] | null)?.length).toBeGreaterThan(0);
	});
});

describe('C20: a passkey added with no name', () => {
	it('gets a plain default name, not allauth\'s "Master key"', async () => {
		await login({ email: PASSKEY_EMAIL, password: MOCK_PASSWORD }, { api });
		await reauthenticate(MOCK_PASSWORD, { api });
		await addPasskey('  ', { api });
		// Node's user agent names no browser or system.
		expect(passkeysOf()[0].name).toBe('Passkey');
	});
});
