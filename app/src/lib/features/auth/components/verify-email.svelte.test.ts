import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { verifyEmail } from '../services.js';
import { session } from '../session.svelte.js';
import VerifyEmail from './verify-email.svelte';

vi.mock('../services.js', () => ({ verifyEmail: vi.fn() }));
const mockedVerify = vi.mocked(verifyEmail);

function appError(overrides: Partial<AppErrorFields>): AppError {
	return new AppError({
		kind: 'validation',
		status: 400,
		code: 'error',
		message: 'Something went wrong.',
		fields: {},
		...overrides
	});
}

afterEach(() => {
	mockedVerify.mockReset();
	session.reset();
});

describe('VerifyEmail', () => {
	it('confirms the key when the page opens, and moves focus to the result', async () => {
		mockedVerify.mockResolvedValue('signed_out');
		const screen = await render(VerifyEmail, { key: 'k1' });

		const heading = screen.getByRole('heading', { name: 'Email verified' });
		await expect.element(heading).toHaveFocus();
		await expect.element(screen.getByText('Sign in to continue.')).toBeVisible();
		await expect.element(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
		await expect.poll(() => document.title).toBe('Email verified · OPEN Pickleball');
		expect(mockedVerify).toHaveBeenCalledExactlyOnceWith('k1');
	});

	it('says the email is changed when this browser is signed in, with a link home', async () => {
		mockedVerify.mockResolvedValue('signed_in');
		const screen = await render(VerifyEmail, { key: 'k1' });

		const heading = screen.getByRole('heading', { name: 'Your email is changed' });
		await expect.element(heading).toHaveFocus();
		await expect.element(screen.getByText('You now sign in with this address.')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Go to Home' }))
			.toHaveAttribute('href', '/');
		await expect.element(screen.getByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
		await expect.poll(() => document.title).toBe('Email changed · OPEN Pickleball');
	});

	it('names no sign-in with the address to a player with no password', async () => {
		session.apply({ status: 'signed_in', email: 'fern@example.com', passwordless: true });
		mockedVerify.mockResolvedValue('signed_in');
		const screen = await render(VerifyEmail, { key: 'k1' });
		await expect
			.element(screen.getByText('We now send emails about your account to this address.'))
			.toBeVisible();
		expect(screen.getByText(/sign in with/).elements()).toHaveLength(0);
	});

	it('says so while it works', async () => {
		mockedVerify.mockReturnValue(new Promise(() => {}));
		const screen = await render(VerifyEmail, { key: 'k1' });
		await expect.element(screen.getByText('Verifying your email…')).toBeVisible();
	});

	it.each([400, 404, 410])('treats a %i as a link that does not work', async (status) => {
		mockedVerify.mockRejectedValue(appError({ status }));
		const screen = await render(VerifyEmail, { key: 'k1' });
		await expect
			.element(screen.getByRole('heading', { name: "This link doesn't work anymore" }))
			.toBeVisible();
		await expect
			.poll(() => document.title)
			.toBe("This link doesn't work anymore · OPEN Pickleball");
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});

	it('says a dead link gets a new one at most once every 3 minutes, not on every sign-in', async () => {
		mockedVerify.mockRejectedValue(appError({ status: 400, code: 'invalid' }));
		const screen = await render(VerifyEmail, { key: 'k1' });

		await expect
			.element(screen.getByRole('heading', { name: "This link doesn't work anymore" }))
			.toBeVisible();
		await expect
			.element(
				screen.getByText(
					"It may have expired or been used already. Sign in, and if your email still needs verifying, we'll send a new link, at most once every 3 minutes."
				)
			)
			.toBeVisible();
	});

	it('shows the failure and can try again when it was not the key', async () => {
		mockedVerify.mockRejectedValueOnce(
			appError({ kind: 'network', status: null, code: 'network', message: 'No connection.' })
		);
		mockedVerify.mockResolvedValueOnce('signed_out');
		const screen = await render(VerifyEmail, { key: 'k1' });

		await expect.element(screen.getByRole('alert')).toHaveTextContent('No connection.');
		await expect.poll(() => document.title).toBe("We couldn't verify your email · OPEN Pickleball");
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByRole('heading', { name: 'Email verified' })).toBeVisible();
		expect(mockedVerify).toHaveBeenCalledTimes(2);
	});
});
