import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import type { MfaType } from '../session.svelte.js';
import { session } from '../session.svelte.js';
import { authenticateWithPasskey } from '../services.js';
import { passkeysSupported } from '../webauthn.js';
import MfaCodeForm from './mfa-code-form.svelte';

vi.mock('../services.js', () => ({
	authenticateMfa: vi.fn(),
	authenticateWithPasskey: vi.fn(),
	cancelMfa: vi.fn()
}));

vi.mock('../webauthn.js', async (original) => ({
	...(await original<typeof import('../webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

const mocked = vi.mocked(authenticateWithPasskey);
const USE = { name: 'Use a passkey' };

async function stage(types: MfaType[], supported = true) {
	vi.mocked(passkeysSupported).mockReturnValue(supported);
	session.apply({ status: 'pending_mfa', types });
	const onsuccess = vi.fn();
	const screen = await render(MfaCodeForm, { onsuccess });
	return { screen, onsuccess };
}

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
});

describe('MfaCodeForm with a passkey', () => {
	it('offers the passkey first, with the code field still below it', async () => {
		const { screen } = await stage(['totp', 'recovery_codes', 'webauthn']);
		const button = screen.getByRole('button', USE);
		await expect.element(button).toBeVisible();
		const field = screen.getByLabelText('Code from your app');
		await expect.element(field).toBeVisible();
		expect(
			button.element().compareDocumentPosition(field.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('offers only what the flow lists: no app code for a passkey account', async () => {
		const { screen } = await stage(['recovery_codes', 'webauthn']);
		await expect.element(screen.getByRole('button', USE)).toBeVisible();
		await expect.element(screen.getByLabelText('Recovery code')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Code from your app');
		expect(screen.container.textContent).not.toContain('Use your authenticator app');
	});

	it('hides the passkey where the browser has none, and keeps the code', async () => {
		const { screen } = await stage(['totp', 'recovery_codes', 'webauthn'], false);
		await expect.element(screen.getByLabelText('Code from your app')).toBeVisible();
		expect(screen.container.textContent).not.toContain('passkey');
	});

	it('signs in with the passkey', async () => {
		mocked.mockResolvedValue({ status: 'signed_in', email: 'twofactor@example.com' });
		const { screen, onsuccess } = await stage(['totp', 'recovery_codes', 'webauthn']);
		await screen.getByRole('button', USE).click();
		await vi.waitFor(() => expect(onsuccess).toHaveBeenCalledOnce());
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
		const { screen, onsuccess } = await stage(['recovery_codes', 'webauthn']);
		await screen.getByRole('button', USE).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		expect(alert.element().textContent).toContain('Incorrect code.');
		expect(onsuccess).not.toHaveBeenCalled();
	});

	it('says no passkey was used on a cancel', async () => {
		mocked.mockRejectedValue(new DOMException('x', 'AbortError'));
		const { screen } = await stage(['recovery_codes', 'webauthn']);
		await screen.getByRole('button', USE).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
	});

	it('shows the wait on a 429', async () => {
		mocked.mockRejectedValue(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'throttled',
				message: 'Too many tries. Try again later.',
				fields: {}
			})
		);
		const { screen } = await stage(['recovery_codes', 'webauthn']);
		await screen.getByRole('button', USE).click();
		await expect.element(screen.getByText('Too many tries. Try again later.')).toBeVisible();
	});

	it('says what to do when the only method is a passkey this browser cannot use', async () => {
		const { screen } = await stage(['webauthn'], false);
		await expect.element(screen.getByText(/This browser can't use your passkey/)).toBeVisible();
		expect(screen.getByRole('button', { name: 'Continue' }).query()).toBeNull();
		await expect.element(screen.getByRole('button', { name: 'Start over' })).toBeVisible();
	});
});
