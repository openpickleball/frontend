/**
 * Which ways to confirm a change of login email offers (issue 522). The backend's 401 lists every
 * way the account has, the password included, but with two-factor on only a two-factor step is
 * enough (backend ADR 0105). These run the store through the real `withReauth`. Made-up addresses.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import { EmailChangeStore } from './email-change.svelte.js';

const ME = 'fern@example.com';
const NEW = 'fern.new@example.net';

type Flow = { id: string; types?: string[] };
const PASSWORD: Flow = { id: 'reauthenticate' };
/** The two-factor flow, with its types in allauth's order. */
const mfa = (...types: string[]): Flow => ({ id: 'mfa_reauthenticate', types });

const asks = (...flows: Flow[]) =>
	toAppError(
		{ status: 401, data: { flows, user: {}, methods: [] }, meta: { is_authenticated: true } },
		new Response(null, { status: 401 })
	);

/** A store whose call is refused once with these flows, then goes through. */
function setup(...flows: Flow[]) {
	const request = vi
		.fn<(email: string) => Promise<string>>()
		.mockRejectedValueOnce(asks(...flows))
		.mockImplementation(async (email) => email);
	const cancel = vi
		.fn<(email: string) => Promise<void>>()
		.mockRejectedValueOnce(asks(...flows))
		.mockResolvedValue();
	const store = new EmailChangeStore({ fetchPending: async () => NEW, request, cancel });
	return { store, request, cancel };
}

/** Wait for the prompt, and say what it offers. */
async function offered() {
	await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
	return { methods: reauthPrompt.request?.methods, codeTypes: reauthPrompt.request?.codeTypes };
}

/** A browser with passkeys. Node has none. */
function browserWithPasskeys() {
	vi.stubGlobal(
		'PublicKeyCredential',
		class {
			static parseCreationOptionsFromJSON() {}
			static parseRequestOptionsFromJSON() {}
		}
	);
	vi.stubGlobal('navigator', { credentials: { create: () => {}, get: () => {} } });
}

beforeEach(() => session.apply({ status: 'signed_in', email: ME }));

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
	vi.unstubAllGlobals();
});

describe('sending a new address', () => {
	it('offers a code and not the password to an account with an app', async () => {
		const { store, request } = setup(PASSWORD, mfa('recovery_codes', 'totp'));
		const sending = store.send(NEW);
		const { methods, codeTypes } = await offered();
		expect(methods).toEqual(['code']);
		expect(codeTypes).toContain('totp');
		expect(codeTypes).toContain('recovery_codes');
		reauthPrompt.settle(true);
		expect(await sending).toBe(true);
		expect(request.mock.calls).toEqual([[NEW], [NEW]]);
		expect(store).toMatchObject({ pending: NEW, problem: '', fieldError: '' });
	});

	it('offers the passkey first, then a code, where the browser has passkeys', async () => {
		browserWithPasskeys();
		const { store } = setup(PASSWORD, mfa('recovery_codes', 'totp', 'webauthn'));
		void store.send(NEW);
		expect((await offered()).methods).toEqual(['passkey', 'code']);
	});

	it('asks for a recovery code when the only two-factor is a passkey this browser cannot use', async () => {
		const { store } = setup(PASSWORD, mfa('recovery_codes', 'webauthn'));
		void store.send(NEW);
		expect(await offered()).toEqual({ methods: ['code'], codeTypes: ['recovery_codes'] });
	});

	it('offers no way, and never the password, when a passkey this browser cannot use is all there is', async () => {
		const { store } = setup(PASSWORD, mfa('webauthn'));
		void store.send(NEW);
		expect((await offered()).methods).toEqual([]);
	});

	it('offers the password to an account whose only listed way is the password', async () => {
		const { store } = setup(PASSWORD);
		const sending = store.send(NEW);
		expect((await offered()).methods).toEqual(['password']);
		reauthPrompt.settle(true);
		expect(await sending).toBe(true);
	});

	it('still offers the password there when the app knows two-factor is off', async () => {
		session.mfaEnrolled = false;
		const { store } = setup(PASSWORD);
		void store.send(NEW);
		expect((await offered()).methods).toEqual(['password']);
	});

	it('sends nothing more when the player cancels the prompt', async () => {
		const { store, request } = setup(PASSWORD, mfa('totp'));
		const sending = store.send(NEW);
		await offered();
		reauthPrompt.settle(false);
		expect(await sending).toBe(false);
		expect(request).toHaveBeenCalledTimes(1);
		expect(store).toMatchObject({ pending: null, problem: '', fieldError: '', busy: null });
	});

	it.each([
		['a sign-out', () => session.apply({ status: 'signed_out' })],
		[
			'another account signing in',
			() => session.apply({ status: 'signed_in', email: 'other@example.com' })
		]
	])('sends nothing more after %s while the prompt is open', async (_, change) => {
		const { store, request } = setup(PASSWORD, mfa('totp'));
		const sending = store.send(NEW);
		await offered();
		change();
		expect(await sending).toBe(false);
		expect(reauthPrompt.request).toBeNull();
		expect(request).toHaveBeenCalledTimes(1);
		expect(store).toMatchObject({ pending: null, problem: '' });
	});
});

describe('cancelling the change', () => {
	it('still offers the password with two-factor on, since the backend takes it there', async () => {
		const { store, cancel } = setup(PASSWORD, mfa('totp'));
		await store.load();
		const cancelling = store.cancel();
		expect((await offered()).methods).toEqual(['password', 'code']);
		reauthPrompt.settle(true);
		expect(await cancelling).toBe(true);
		expect(cancel).toHaveBeenCalledTimes(2);
	});
});
