/**
 * An account with no password and no two-factor has no way to confirm that it is them. It is told
 * to set a password, never asked for one it doesn't have. Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_WAY_TO_CONFIRM, type AppError } from '#lib/api/index.js';
import {
	ReauthCancelled,
	canConfirm,
	confirmItsYou,
	reauthPrompt,
	withReauth
} from './reauth.svelte';
import { session } from './session.svelte';
import { allauthReauth, openReauth } from './testing/reauth';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com', passwordless: true });
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

const refusedWith = (error: AppError) =>
	vi.fn<() => Promise<string>>().mockRejectedValueOnce(error).mockResolvedValueOnce('done');

describe('withReauth for an account with no password', () => {
	it.each([
		['the OPEN API', openReauth],
		['allauth', () => allauthReauth([])]
	])('says there is no way to confirm, without asking, for %s', async (_, refusal) => {
		session.mfaEnrolled = false;
		const call = refusedWith(refusal());
		await expect(withReauth(call)).rejects.toMatchObject({
			code: NO_WAY_TO_CONFIRM,
			message: expect.stringContaining('Set a password in Password and security')
		});
		expect(reauthPrompt.request).toBeNull();
		expect(call).toHaveBeenCalledOnce();
		expect(session.isSignedIn).toBe(true);
	});

	it('asks for a code only, when it has two-factor', async () => {
		session.mfaEnrolled = true;
		session.totp = true;
		const result = withReauth(refusedWith(openReauth()));
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		reauthPrompt.settle(true);
		expect(await result).toBe('done');
	});

	it('still offers the password when allauth lists it: it was set somewhere else', async () => {
		session.mfaEnrolled = false;
		const result = withReauth(refusedWith(allauthReauth(['reauthenticate'])));
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['password']));
		reauthPrompt.settle(true);
		expect(await result).toBe('done');
	});
});

describe('confirmItsYou', () => {
	it('asks for a code only, for an account with no password', async () => {
		session.mfaEnrolled = true;
		expect(canConfirm()).toBe(true);
		const asked = confirmItsYou();
		expect(reauthPrompt.request?.methods).not.toContain('password');
		reauthPrompt.settle(true);
		await expect(asked).resolves.toBeUndefined();
	});

	it('offers the password to an account that has one, and stops on Cancel', async () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		session.mfaEnrolled = false;
		const asked = confirmItsYou();
		expect(reauthPrompt.request?.methods).toEqual(['password']);
		reauthPrompt.settle(false);
		await expect(asked).rejects.toBeInstanceOf(ReauthCancelled);
	});

	it('is not possible with neither', async () => {
		session.mfaEnrolled = false;
		expect(canConfirm()).toBe(false);
		await expect(confirmItsYou()).rejects.toMatchObject({ code: NO_WAY_TO_CONFIRM });
		expect(reauthPrompt.request).toBeNull();
	});

	it('stops when the account left while it asked', async () => {
		session.mfaEnrolled = true;
		const asked = confirmItsYou();
		reauthPrompt.settle(true);
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		await expect(asked).rejects.toBeInstanceOf(ReauthCancelled);
	});
});
