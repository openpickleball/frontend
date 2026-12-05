import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session } from '../session.svelte.js';
import { loginWithPasskey } from '../services.js';
import { passkeysSupported } from '../webauthn.js';
import LoginForm from './login-form.svelte';

// The services have their own tests against the mock API. Here they are stand-ins.
vi.mock('../services.js', () => ({
	login: vi.fn(),
	loginWithPasskey: vi.fn(),
	authenticateMfa: vi.fn(),
	authenticateWithPasskey: vi.fn(),
	cancelMfa: vi.fn()
}));

vi.mock('../webauthn.js', async (original) => ({
	...(await original<typeof import('../webauthn.js')>()),
	passkeysSupported: vi.fn()
}));

const mocked = vi.mocked(loginWithPasskey);

beforeEach(() => {
	session.apply({ status: 'signed_out' });
	vi.mocked(passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
});

const PASSKEY = { name: 'Sign in with a passkey' };

describe('LoginForm with passkeys', () => {
	it('offers a passkey first, then the email and password', async () => {
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		const button = screen.getByRole('button', PASSKEY);
		await expect.element(button).toBeVisible();
		const email = screen.getByLabelText('Email').element();
		expect(
			button.element().compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await expect.element(screen.getByText('or', { exact: true })).toBeVisible();
	});

	it('hides the passkey where the browser has none', async () => {
		vi.mocked(passkeysSupported).mockReturnValue(false);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await expect.element(screen.getByLabelText('Email')).toBeVisible();
		expect(screen.container.textContent).not.toContain('passkey');
	});

	it('signs in with the passkey alone', async () => {
		const onsuccess = vi.fn();
		mocked.mockImplementation(async () => {
			session.apply({ status: 'signed_in', email: 'passkey@example.com' });
			return { status: 'signed_in', email: 'passkey@example.com' };
		});
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByRole('button', PASSKEY).click();
		await vi.waitFor(() => expect(onsuccess).toHaveBeenCalledOnce());
	});

	it('says no passkey was used when the player cancels, and stays on the form', async () => {
		const onsuccess = vi.fn();
		mocked.mockRejectedValue(new DOMException('x', 'NotAllowedError'));
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByRole('button', PASSKEY).click();
		await expect.element(screen.getByText('No passkey was used.')).toBeVisible();
		expect(onsuccess).not.toHaveBeenCalled();
		await expect.element(screen.getByLabelText('Email')).toBeVisible();
	});

	it("shows the backend's message for a passkey it doesn't know", async () => {
		mocked.mockRejectedValue(
			new AppError({
				kind: 'validation',
				status: 400,
				code: 'incorrect_code',
				message: 'Incorrect code.',
				fields: { credential: ['Incorrect code.'] }
			})
		);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByRole('button', PASSKEY).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		expect(alert.element().textContent).toContain("That passkey didn't work.");
		expect(alert.element().textContent).toContain('Incorrect code.');
	});

	it('shows the per-network passkey limit on a 429, not the password lockout', async () => {
		mocked.mockRejectedValue(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'throttled',
				message: 'Too many tries.',
				fields: {}
			})
		);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByRole('button', PASSKEY).click();
		await expect
			.element(screen.getByText('Too many passkey tries from this network.'))
			.toBeVisible();
	});

	it('runs one attempt at a time', async () => {
		let finish: () => void = () => undefined;
		mocked.mockImplementation(
			() =>
				new Promise((resolve) => {
					finish = () => resolve({ status: 'signed_out' });
				})
		);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		const button = screen.getByRole('button', PASSKEY);
		await button.click();
		await expect
			.element(screen.getByRole('button', { name: /Waiting for your passkey/ }))
			.toHaveAttribute('aria-busy', 'true');
		await screen.getByRole('button', { name: /Waiting for your passkey/ }).click({ force: true });
		expect(mocked).toHaveBeenCalledOnce();
		finish();
	});
});
