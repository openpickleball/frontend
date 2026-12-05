import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { reauthPrompt, requestReauth } from '../reauth.svelte.js';
import { reauthenticate, reauthenticateMfa, reauthenticateWithPasskey } from '../services.js';
import { session } from '../session.svelte.js';
import ReauthPrompt from './reauth-prompt.svelte';

vi.mock('../services.js', () => ({
	reauthenticate: vi.fn(),
	reauthenticateMfa: vi.fn(),
	reauthenticateWithPasskey: vi.fn()
}));
const mocked = vi.mocked(reauthenticateWithPasskey);

afterEach(() => {
	reauthPrompt.settle(false);
	vi.resetAllMocks();
	session.reset();
});

const USE = { name: 'Use a passkey' };

describe('ReauthPrompt with a passkey', () => {
	it('offers the passkey first, focused, and resolves true once it is used', async () => {
		mocked.mockResolvedValue();
		const screen = await render(ReauthPrompt);
		const asked = requestReauth(['passkey', 'password', 'code']);
		const button = screen.getByRole('button', USE);
		await expect.element(button).toHaveFocus();
		await expect.element(screen.getByText('Use your passkey to continue.')).toBeVisible();
		expect(screen.getByRole('button', { name: 'Confirm' }).query()).toBeNull();
		await button.click();
		expect(await asked).toBe(true);
		expect(reauthenticate).not.toHaveBeenCalled();
	});

	it('switches to the password or a code, and back', async () => {
		const screen = await render(ReauthPrompt);
		void requestReauth(['passkey', 'password', 'code']);
		await screen.getByRole('button', { name: 'Use your password instead' }).click();
		await expect.element(screen.getByLabelText('Password', { exact: true })).toHaveFocus();
		await screen.getByRole('button', { name: 'Use a code instead' }).click();
		await expect.element(screen.getByLabelText('Code from your app')).toHaveFocus();
		await screen.getByRole('button', { name: 'Use a passkey instead' }).click();
		await expect.element(screen.getByRole('button', USE)).toHaveFocus();
		expect(reauthenticateMfa).not.toHaveBeenCalled();
	});

	it('says no passkey was used on a cancel, and stays open', async () => {
		mocked.mockRejectedValue(new DOMException('x', 'NotAllowedError'));
		const screen = await render(ReauthPrompt);
		void requestReauth(['passkey', 'password']);
		await screen.getByRole('button', USE).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
		await expect.element(screen.getByRole('dialog')).toBeVisible();
	});

	it("shows the backend's message for a wrong passkey", async () => {
		mocked.mockRejectedValue(
			new AppError({
				kind: 'validation',
				status: 400,
				code: 'incorrect_code',
				message: 'Incorrect code.',
				fields: { credential: ['Incorrect code.'] }
			})
		);
		const screen = await render(ReauthPrompt);
		void requestReauth(['passkey', 'code']);
		await screen.getByRole('button', USE).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		expect(alert.element().textContent).toContain('Incorrect code.');
	});

	it('closes on Escape by keyboard', async () => {
		const screen = await render(ReauthPrompt);
		const asked = requestReauth(['passkey']);
		await expect.element(screen.getByRole('button', USE)).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		expect(await asked).toBe(false);
	});

	it('asks for a recovery code first when the code step takes no app code', async () => {
		const screen = await render(ReauthPrompt);
		void requestReauth(['code'], ['recovery_codes']);
		await expect.element(screen.getByLabelText('Recovery code')).toHaveFocus();
		expect(screen.getByRole('button', { name: 'Use your authenticator app' }).query()).toBeNull();
	});
});
