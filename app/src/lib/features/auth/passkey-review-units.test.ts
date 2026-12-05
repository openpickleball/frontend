/**
 * Review round 1 of frontend#440, small units: allauth's 409 on adding a passkey keeps its text
 * (C11), `InvalidStateError` from a sign-in says nothing about a passkey already on the device
 * (C17), an empty passkey name becomes a plain default, not allauth's "Master key" (C20), and the
 * reauthentication prompt never offers a passkey the browser can't use, nor drops a code type
 * the backend named (C5, C6).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toAppError } from '#lib/api/index.js';
import { defaultPasskeyName } from './passkeys';
import { reauthPrompt, requestReauth, withReauth } from './reauth.svelte';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';
import { PASSKEY_FAILED, getPasskeyCredential, passkeyErrorMessage } from './webauthn';

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const UNVERIFIED =
	'You cannot activate two-factor authentication until you have verified your email address.';

describe('C11: allauth 409 on a passkey add', () => {
	it("shows the backend's message for unverified_email", () => {
		const error = toAppError(
			{ status: 409, errors: [{ code: 'unverified_email', message: UNVERIFIED }] },
			new Response(null, { status: 409 })
		);
		expect(error.message).toBe(UNVERIFIED);
	});
});

describe('C17: InvalidStateError when using a passkey', () => {
	it('says the device could not use a passkey', async () => {
		stubPasskeys(() => ({ error: 'InvalidStateError' }));
		const error = await getPasskeyCredential({ challenge: 'made-up' }).catch(
			(cause: unknown) => cause
		);
		expect(passkeyErrorMessage(error)).toBe(PASSKEY_FAILED);
	});
});

describe('C20: the name of a passkey added with none', () => {
	it('names the browser and the system', () => {
		expect(
			defaultPasskeyName(
				'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
			)
		).toBe('Chrome on Android');
	});

	it('falls back to "Passkey"', () => {
		expect(defaultPasskeyName('')).toBe('Passkey');
		expect(defaultPasskeyName('made-up-client/1.0')).toBe('Passkey');
	});
});

const flow401 = (types: string[]) =>
	toAppError(
		{
			status: 401,
			data: { flows: [{ id: 'mfa_reauthenticate', types }], user: {}, methods: [] },
			meta: { is_authenticated: true }
		},
		new Response(null, { status: 401 })
	);

describe('C5: a passkey this browser cannot use', () => {
	it('is never offered, even when it is the only way', () => {
		void requestReauth(['passkey']);
		expect(reauthPrompt.request?.methods).toEqual([]);
	});

	it('leaves the other ways', () => {
		void requestReauth(['passkey', 'code']);
		expect(reauthPrompt.request?.methods).toEqual(['code']);
	});
});

describe('C6: the code types the backend named', () => {
	it('keeps an app code the flow lists, even when the session thought there was no app', async () => {
		session.apply({ status: 'signed_in', email: 'passkey@example.com' });
		session.mfaEnrolled = true;
		session.totp = false;
		const call = vi.fn().mockRejectedValueOnce(flow401(['totp', 'recovery_codes']));
		void withReauth(call).catch(() => undefined);
		await vi.waitFor(() =>
			expect(reauthPrompt.request?.codeTypes).toEqual(['totp', 'recovery_codes'])
		);
	});
});
