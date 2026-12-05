/**
 * Review round 1 of frontend#440 for the reauthentication prompt: with no way this browser can
 * use, it says so and offers no button that would throw (C5), and a 429 after a passkey says
 * tries failed (C4).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { reauthPrompt, requestReauth } from '../reauth.svelte.js';
import { reauthenticateWithPasskey } from '../services.js';
import { session } from '../session.svelte.js';
import ReauthPrompt from './reauth-prompt.svelte';

vi.mock('../services.js', () => ({
	reauthenticate: vi.fn(),
	reauthenticateMfa: vi.fn(),
	reauthenticateWithPasskey: vi.fn()
}));

afterEach(() => {
	reauthPrompt.settle(false);
	vi.resetAllMocks();
	vi.unstubAllGlobals();
	session.reset();
});

describe('C5: nothing this browser can use', () => {
	it('says so, with Cancel only', async () => {
		vi.stubGlobal('PublicKeyCredential', undefined);
		const screen = await render(ReauthPrompt);
		const asked = requestReauth(['passkey']);
		const dialog = screen.getByRole('dialog');
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent).toContain("This browser can't use a passkey.");
		expect(screen.getByRole('button', { name: 'Use a passkey' }).query()).toBeNull();
		expect(screen.getByRole('button', { name: 'Confirm' }).query()).toBeNull();
		expect(screen.getByLabelText('Password', { exact: true }).query()).toBeNull();
		await screen.getByRole('button', { name: 'Cancel' }).click();
		expect(await asked).toBe(false);
	});
});

describe('C4: a 429 after a passkey', () => {
	it('says tries failed, not a server message', async () => {
		vi.mocked(reauthenticateWithPasskey).mockRejectedValue(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'throttled',
				message: 'Too many attempts. Wait a moment and try again.',
				fields: {}
			})
		);
		const screen = await render(ReauthPrompt);
		void requestReauth(['passkey', 'password']);
		await screen.getByRole('button', { name: 'Use a passkey' }).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		expect(alert.element().textContent).toContain('Too many failed tries.');
	});
});
