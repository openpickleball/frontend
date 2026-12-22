/**
 * An account with no password whose two-factor is not known: read it before anything asks for a code
 * it may not have (review finding 3, frontend#765). Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_WAY_TO_CONFIRM } from '#lib/api/index.js';
import { checkMfaEnrolled } from './account-state';
import { canConfirm, confirmItsYou, reauthPrompt, withReauth } from './reauth.svelte';
import { session } from './session.svelte';
import { openReauth } from './testing/reauth';

vi.mock('./account-state.js', async (original) => ({
	...(await original<typeof import('./account-state')>()),
	checkMfaEnrolled: vi.fn()
}));

const EMAIL = 'player@example.com';
const finds = (enrolled: boolean | null) =>
	vi.mocked(checkMfaEnrolled).mockImplementation(async () => {
		if (enrolled !== null) session.mfaEnrolled = enrolled;
		return enrolled;
	});

beforeEach(() => {
	vi.mocked(checkMfaEnrolled).mockReset();
	session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

it('is neither yes nor no', () => {
	expect(canConfirm()).toBeNull();
});

describe.each([
	['confirmItsYou', () => confirmItsYou()],
	[
		'withReauth',
		() =>
			withReauth(
				vi
					.fn<() => Promise<void>>()
					.mockRejectedValueOnce(openReauth())
					.mockResolvedValueOnce(undefined)
			)
	]
])('%s', (_, ask) => {
	it('asks for nothing when the read finds no two-factor', async () => {
		finds(false);
		await expect(ask()).rejects.toMatchObject({ code: NO_WAY_TO_CONFIRM });
		expect(reauthPrompt.request).toBeNull();
	});

	it('asks for a code when the read finds two-factor', async () => {
		finds(true);
		const asked = ask();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
		expect(checkMfaEnrolled).toHaveBeenCalledOnce();
		reauthPrompt.settle(true);
		await expect(asked).resolves.toBeUndefined();
	});

	it('says that it could not check when the read fails', async () => {
		finds(null);
		await expect(ask()).rejects.toMatchObject({
			message: expect.stringMatching(/check .*try again/i)
		});
		expect(reauthPrompt.request).toBeNull();
	});
});

it('makes no call for an account with a password', async () => {
	session.apply({ status: 'signed_in', email: EMAIL });
	expect(canConfirm()).toBe(true);
	const asked = confirmItsYou();
	expect(reauthPrompt.request).not.toBeNull();
	reauthPrompt.settle(true);
	await asked;
	expect(checkMfaEnrolled).not.toHaveBeenCalled();
});
