import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { session, type SessionState } from '../session.svelte.js';
import { authenticateMfa, authenticateWithPasskey, login, loginWithPasskey } from '../services.js';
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
	passkeysSupported: () => true
}));

const SIGNED_IN: SessionState = { status: 'signed_in', email: 'player@example.com' };

/** As the real services do: the store changes first, then the call answers. */
async function succeed() {
	session.apply(SIGNED_IN);
	return SIGNED_IN;
}

afterEach(async () => {
	await cleanup();
	vi.resetAllMocks();
	session.reset();
});

/** The page is still reading the account: `onsuccess` was called, and nothing has moved on yet. */
async function expectSigningIn(
	screen: Awaited<ReturnType<typeof render>>,
	onsuccess: ReturnType<typeof vi.fn>
) {
	await vi.waitFor(() => expect(onsuccess).toHaveBeenCalledOnce());
	await tick();
	await expect.element(screen.getByRole('status')).toHaveTextContent('Signing you in…');
	expect(screen.getByRole('heading', { name: 'Sign in' }).query()).toBeNull();
	expect(screen.getByLabelText('Email').query()).toBeNull();
}

describe('LoginForm once the player is signed in (frontend#957)', () => {
	it('does not go back to the sign-in card after a passkey at the two-factor step', async () => {
		vi.mocked(authenticateWithPasskey).mockImplementation(succeed);
		session.apply({ status: 'pending_mfa', types: ['totp', 'webauthn'] });
		const onsuccess = vi.fn();
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByRole('button', { name: 'Use a passkey' }).click();
		await expectSigningIn(screen, onsuccess);
	});

	it('does not go back to the sign-in card after a code', async () => {
		vi.mocked(authenticateMfa).mockImplementation(succeed);
		session.apply({ status: 'pending_mfa', types: ['totp'] });
		const onsuccess = vi.fn();
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByLabelText('Code from your app').fill('123456');
		await screen.getByRole('button', { name: 'Continue' }).click();
		await expectSigningIn(screen, onsuccess);
	});

	it('takes the card away after a sign-in with the password', async () => {
		vi.mocked(login).mockImplementation(succeed);
		session.apply({ status: 'signed_out' });
		const onsuccess = vi.fn();
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByLabelText('Email').fill('player@example.com');
		await screen.getByLabelText('Password', { exact: true }).fill('made-up-password');
		await screen.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expectSigningIn(screen, onsuccess);
	});

	it('takes the card away after a sign-in with a passkey alone', async () => {
		vi.mocked(loginWithPasskey).mockImplementation(succeed);
		session.apply({ status: 'signed_out' });
		const onsuccess = vi.fn();
		const screen = await render(LoginForm, { onsuccess });
		await screen.getByRole('button', { name: 'Sign in with a passkey' }).click();
		await expectSigningIn(screen, onsuccess);
	});

	it('shows the card again when the session ends before the next page', async () => {
		session.apply(SIGNED_IN);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await expect.element(screen.getByRole('status')).toHaveTextContent('Signing you in…');
		session.apply({ status: 'signed_out' });
		await expect.element(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	});
});
