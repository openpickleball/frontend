import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session } from '../session.svelte.js';
import { login } from '../services.js';
import LoginForm from './login-form.svelte';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles

// The service has its own tests against the mock API. Here it is a stand-in that does what the
// real one does for an account whose email isn't verified: the store goes pending, with the address.
vi.mock('../services.js', () => ({
	login: vi.fn(),
	authenticateMfa: vi.fn(),
	cancelMfa: vi.fn()
}));
const mockedLogin = vi.mocked(login);

function pendingLogin() {
	mockedLogin.mockImplementation(async ({ email }) => {
		session.apply({ status: 'pending_verification' }, email);
		return { status: 'pending_verification' };
	});
}

const EMAIL = 'unverified.player@example.com';
const FIRST = "Your email isn't verified yet";
const AGAIN = "Your email still isn't verified";
const WAIT =
	'Signing in emails you a new link, at most once every 3 minutes. If you tried in the last few minutes, use the link from then, and wait 3 minutes before you try again.';
const SPAM =
	"Not in your inbox? Check your spam folder. Open the link, then sign in again here. Opening it doesn't sign you in.";

beforeEach(() => {
	session.apply({ status: 'signed_out' });
});

afterEach(async () => {
	mockedLogin.mockReset();
	session.reset();
	await page.viewport(414, 896);
});

type Screen = Awaited<ReturnType<typeof render>>;

async function fill(screen: Screen, email: string, password = 'a-password') {
	await screen.getByLabelText('Email').fill(email);
	await screen.getByLabelText('Password', { exact: true }).fill(password);
}

function verifyAlert(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-slot="alert"][tabindex="-1"]');
}

describe('LoginForm, sign in before the email is verified', () => {
	it('says the password is right, names the address, and moves focus to the notice', async () => {
		pendingLogin();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await fill(screen, EMAIL);
		await screen.getByRole('button', { name: 'Sign in' }).click();

		const alert = screen.getByRole('status', { name: FIRST });
		await expect.element(alert).toBeVisible();
		await expect
			.element(alert)
			.toMatchTextContent(
				`Your password is right, but you need to verify ${EMAIL} before you can sign in.`
			);
		await expect.element(alert).toMatchTextContent(WAIT);
		await expect.element(alert).toMatchTextContent(SPAM);
		await expect.element(alert).toHaveAccessibleDescription(/Your password is right/);
		await expect.element(alert.getByText(EMAIL)).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement).toBe(verifyAlert()));
		expect(verifyAlert()).not.toBeNull();
		expect(document.body.textContent).not.toMatch(/sent you a new link|we sent a new link/i);
		await expect.element(screen.getByText('Check your email')).not.toBeInTheDocument();
	});

	it('says the email is still not verified on the second try, and moves focus again', async () => {
		pendingLogin();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await fill(screen, EMAIL);
		const button = screen.getByRole('button', { name: 'Sign in' });
		await button.click();
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement).toBe(verifyAlert()));

		(button.element() as HTMLButtonElement).focus();
		expect(document.activeElement).toBe(button.element());
		await button.click();

		await expect.element(screen.getByRole('status', { name: AGAIN })).toBeVisible();
		await expect.element(screen.getByText(FIRST)).not.toBeInTheDocument();
		expect(mockedLogin).toHaveBeenCalledTimes(2);
		await vi.waitFor(() => expect(document.activeElement).toBe(verifyAlert()));
	});

	it('keeps the check your email notice, and focus, when no attempt was made here', async () => {
		session.apply({ status: 'pending_verification' }, EMAIL);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });

		const alert = screen.getByRole('status', { name: 'Check your email' });
		await expect.element(alert).toBeVisible();
		await expect
			.element(alert)
			.toMatchTextContent(
				`We sent a link to ${EMAIL}. Open it to verify your email, then sign in below. Signing in again with the same email sends a new link, at most once every 3 minutes. Check your spam folder too.`
			);
		expect(document.activeElement).not.toBe(alert.element());
		expect(document.activeElement).toBe(document.body);
	});

	it('goes back to check your email after a later try fails for another reason', async () => {
		pendingLogin();
		mockedLogin.mockImplementationOnce(async ({ email }) => {
			session.apply({ status: 'pending_verification' }, email);
			return { status: 'pending_verification' };
		});
		mockedLogin.mockRejectedValueOnce(
			new AppError({
				kind: 'validation',
				status: 400,
				code: 'email_password_mismatch',
				message: 'Wrong.',
				fields: {}
			})
		);
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await fill(screen, EMAIL);
		await screen.getByRole('button', { name: 'Sign in' }).click();
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await screen.getByRole('button', { name: 'Sign in' }).click();

		await expect.element(screen.getByText("That email and password don't match.")).toBeVisible();
		await expect.element(screen.getByRole('status', { name: 'Check your email' })).toBeVisible();
		await expect.element(screen.getByText(FIRST)).not.toBeInTheDocument();
	});

	it('works by keyboard: Enter signs in, focus lands on the notice, Tab goes to the form', async () => {
		pendingLogin();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await fill(screen, EMAIL);
		const password = screen.getByLabelText('Password', { exact: true });

		(password.element() as HTMLInputElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement).toBe(verifyAlert()));

		(password.element() as HTMLInputElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByRole('status', { name: AGAIN })).toBeVisible();
		await vi.waitFor(() => expect(document.activeElement).toBe(verifyAlert()));

		// The passkey comes first in the form where the browser has passkeys (frontend#440).
		await userEvent.keyboard('{Tab}');
		await expect
			.element(screen.getByRole('button', { name: 'Sign in with a passkey' }))
			.toHaveFocus();
		await userEvent.keyboard('{Tab}');
		await expect.element(screen.getByLabelText('Email')).toHaveFocus();
	});

	it('fits 320px with a long address, with no sideways scroll', async () => {
		await page.viewport(320, 800);
		pendingLogin();
		const long = 'a.very.long.made.up.address.for.testing@example.com';
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await fill(screen, long);
		await screen.getByRole('button', { name: 'Sign in' }).click();

		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await expect.element(screen.getByRole('status', { name: FIRST }).getByText(long)).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});
