/**
 * Review round 1 of frontend#440 for the sign-in forms: a 429 says what is true for a passkey
 * (C4), and one attempt at a time across the passkey, the code or password, and Start over (C9).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import type { MfaType } from '../session.svelte.js';
import { session } from '../session.svelte.js';
import {
	authenticateMfa,
	authenticateWithPasskey,
	cancelMfa,
	login,
	loginWithPasskey
} from '../services.js';
import LoginForm from './login-form.svelte';
import MfaCodeForm from './mfa-code-form.svelte';

vi.mock('../services.js', () => ({
	login: vi.fn(),
	loginWithPasskey: vi.fn(),
	authenticateMfa: vi.fn(),
	authenticateWithPasskey: vi.fn(),
	cancelMfa: vi.fn()
}));

afterEach(() => {
	vi.resetAllMocks();
	session.reset();
});

const throttled = (retryAfter?: number) => {
	const error = new AppError({
		kind: 'throttled',
		status: 429,
		code: 'throttled',
		message: 'Too many attempts. Wait a moment and try again.',
		fields: {}
	});
	if (retryAfter !== undefined) error.retryAfter = retryAfter;
	return error;
};
const never = () => new Promise<never>(() => undefined);
/** Press a control even while it is styled as disabled, as a script or a quick tap could. */
const press = (element: Element) => (element as HTMLElement).click();

async function mfaStage(types: MfaType[] = ['totp', 'recovery_codes', 'webauthn']) {
	session.apply({ status: 'pending_mfa', types });
	return render(MfaCodeForm, { onsuccess: vi.fn() });
}

describe('C4: a 429 after a passkey', () => {
	it('at sign-in, names the per-network limit and offers no password reset', async () => {
		session.apply({ status: 'signed_out' });
		vi.mocked(loginWithPasskey).mockRejectedValue(throttled());
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByRole('button', { name: 'Sign in with a passkey' }).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		const text = alert.element().textContent ?? '';
		expect(text).toContain('Too many passkey tries from this network.');
		expect(text).not.toContain('password');
		expect(alert.getByRole('link').query()).toBeNull();
	});

	it('at the two-factor stage, says tries failed and how long to wait', async () => {
		vi.mocked(authenticateWithPasskey).mockRejectedValue(throttled(240));
		const screen = await mfaStage();
		await screen.getByRole('button', { name: 'Use a passkey' }).click();
		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		const text = alert.element().textContent ?? '';
		expect(text).toContain('Too many failed tries.');
		expect(text).toContain('about 4 minutes');
	});
});

describe('C9: one attempt at a time at the two-factor stage', () => {
	it('holds Start over and the code while the passkey runs', async () => {
		vi.mocked(authenticateWithPasskey).mockImplementation(never);
		const screen = await mfaStage();
		await screen.getByRole('button', { name: 'Use a passkey' }).click();
		const startOver = screen.getByRole('button', { name: 'Start over' });
		await expect.element(startOver).toHaveAttribute('aria-disabled', 'true');
		press(startOver.element());
		await screen.getByLabelText('Code from your app').fill('123456');
		press(screen.getByRole('button', { name: 'Continue' }).element());
		await new Promise((done) => setTimeout(done, 50));
		expect(cancelMfa).not.toHaveBeenCalled();
		expect(authenticateMfa).not.toHaveBeenCalled();
		expect(session.mfaTimedOut).toBe(false);
	});

	it('holds the passkey while a code is checked', async () => {
		vi.mocked(authenticateMfa).mockImplementation(never);
		const screen = await mfaStage();
		await screen.getByLabelText('Code from your app').fill('123456');
		await screen.getByRole('button', { name: 'Continue' }).click();
		const passkey = screen.getByRole('button', { name: 'Use a passkey' });
		await expect.element(passkey).toHaveAttribute('aria-disabled', 'true');
		press(passkey.element());
		await new Promise((done) => setTimeout(done, 50));
		expect(authenticateWithPasskey).not.toHaveBeenCalled();
	});
});

describe('C9: one attempt at a time at sign-in', () => {
	it('holds the password sign-in while the passkey runs, and the passkey while it signs in', async () => {
		session.apply({ status: 'signed_out' });
		vi.mocked(loginWithPasskey).mockImplementation(never);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByRole('button', { name: 'Sign in with a passkey' }).click();
		await screen.getByLabelText('Email').fill('made-up@example.com');
		await screen.getByLabelText('Password', { exact: true }).fill('a-made-up-password');
		const signIn = screen.getByRole('button', { name: 'Sign in', exact: true });
		await expect.element(signIn).toHaveAttribute('aria-disabled', 'true');
		press(signIn.element());
		await new Promise((done) => setTimeout(done, 50));
		expect(login).not.toHaveBeenCalled();
	});

	it('holds the passkey while the password signs in', async () => {
		session.apply({ status: 'signed_out' });
		vi.mocked(login).mockImplementation(never);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByLabelText('Email').fill('made-up@example.com');
		await screen.getByLabelText('Password', { exact: true }).fill('a-made-up-password');
		await screen.getByRole('button', { name: 'Sign in', exact: true }).click();
		const passkey = screen.getByRole('button', { name: 'Sign in with a passkey' });
		await expect.element(passkey).toHaveAttribute('aria-disabled', 'true');
		press(passkey.element());
		await new Promise((done) => setTimeout(done, 50));
		expect(loginWithPasskey).not.toHaveBeenCalled();
	});
});
