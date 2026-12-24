/**
 * Turning two-factor off on an account with no password (frontend#766): its player signs in with a
 * connected account, so no text says that a password signs them in. Made-up data only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '../session.svelte.js';
import { listAuthenticators } from '../two-factor.js';
import PasskeySettings from './passkey-settings.svelte';
import TwoFactorSettings from './two-factor-settings.svelte';

vi.mock('../two-factor.js', () => ({
	activateTotp: vi.fn(),
	deactivateTotp: vi.fn(),
	getRecoveryCodes: vi.fn(),
	getTotpSetup: vi.fn(),
	listAuthenticators: vi.fn(),
	regenerateRecoveryCodes: vi.fn()
}));

const CREATED = new Date('2026-10-01T12:00:00Z');

function signIn(passwordless: boolean) {
	session.apply({
		status: 'signed_in',
		email: 'tamsin.vale@example.com',
		...(passwordless ? { passwordless: true as const } : {})
	});
	session.mfaEnrolled = true;
}

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
});

const description = () =>
	page
		.getByRole('alertdialog')
		.element()
		.querySelector('[data-slot="alert-dialog-description"]')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

describe('removing the last passkey', () => {
	it.each([
		[true, 'You can still sign in with an account you connected.'],
		[false, 'You can still sign in with your password.']
	])('with no password: %s', async (passwordless, last) => {
		signIn(passwordless);
		await render(PasskeySettings, {
			passkeys: [{ id: 'pk-made-up-1', name: 'Phone', createdAt: CREATED, lastUsedAt: null }],
			lastMethod: true,
			onchange: vi.fn(),
			onadded: vi.fn()
		});
		await page.getByRole('button', { name: /^Remove/ }).click();
		await expect.element(page.getByRole('alertdialog')).toBeVisible();
		expect(description()).toBe(
			`It's your last two-factor method, so this turns two-factor authentication off and your recovery codes stop working. ${last} This also signs you out on your other devices.`
		);
	});
});

describe('turning two-factor off', () => {
	it.each([
		[true, "Signing in won't ask for a code any more, and your recovery codes stop working."],
		[false, 'Signing in will need only your password again, and your recovery codes stop working.']
	])('with no password: %s', async (passwordless, first) => {
		signIn(passwordless);
		vi.mocked(listAuthenticators).mockResolvedValue({
			totp: { createdAt: CREATED },
			recoveryCodes: { total: 10, unused: 8 },
			passkeys: []
		});
		await render(TwoFactorSettings);
		await page.getByRole('button', { name: /^Turn off/ }).click();
		await expect.element(page.getByRole('alertdialog')).toBeVisible();
		expect(description()).toBe(`${first} This also signs you out on your other devices.`);
	});
});
