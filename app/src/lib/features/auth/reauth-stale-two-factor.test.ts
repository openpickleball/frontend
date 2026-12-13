/**
 * Two-factor turned on in another tab or on another device (issue 522): this tab still thinks it
 * is off, and the backend's 401 lists a code. That list is the account's state now, so the code
 * stays. The OPEN API's 403 lists nothing of the account, so there this tab's state still counts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAppError, type ReauthMethod } from '#lib/api/index.js';
import { reauthPrompt, withReauth } from './reauth.svelte';
import { session } from './session.svelte';
import { stubPasskeys } from './testing/fake-passkeys';

const asks = (...types: string[]) =>
	toAppError(
		{
			status: 401,
			data: { flows: [{ id: 'reauthenticate' }, { id: 'mfa_reauthenticate', types }] },
			meta: { is_authenticated: true }
		},
		new Response(null, { status: 401 })
	);

const openAsks = () =>
	toAppError(
		{ code: 'reauthentication_required', message: 'Confirm it is you.', errors: [] },
		new Response(null, { status: 403 })
	);

/** What the prompt offers after this refusal. */
async function offered(refusal: Error, only?: ReauthMethod[]) {
	const call = vi.fn<() => Promise<void>>().mockRejectedValueOnce(refusal).mockResolvedValue();
	void withReauth(call, { only }).catch(() => {});
	await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
	return { methods: reauthPrompt.request?.methods, codeTypes: reauthPrompt.request?.codeTypes };
}

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.mfaEnrolled = false;
	session.totp = false;
	session.passkeys = 0;
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('a 401 that lists a code while this tab thinks two-factor is off', () => {
	it('offers the code beside the passkey, for a call that takes no password', async () => {
		stubPasskeys(() => ({ id: 'made-up' }));
		expect(await offered(asks('recovery_codes', 'totp', 'webauthn'), ['passkey', 'code'])).toEqual({
			methods: ['passkey', 'code'],
			codeTypes: ['recovery_codes', 'totp']
		});
	});

	it('offers the code beside the password, for a call that takes either', async () => {
		expect((await offered(asks('recovery_codes', 'totp'))).methods).toEqual(['password', 'code']);
	});

	it("still leaves the code out after the OPEN API's 403", async () => {
		expect((await offered(openAsks())).methods).toEqual(['password']);
	});
});
