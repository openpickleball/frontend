/** What the notice says after a sign out that was not confirmed (frontend#652). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { logout } from '../services.js';
import { session } from '../session.svelte.js';
import SignOutUnsure from './sign-out-unsure.svelte';

vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {})
}));

const EMAIL = 'quill@example.com';
const UNSURE = "We couldn't confirm that you're signed out.";
const STILL = "You're still signed in.";
const props = { onsignedout: vi.fn(), before: 'someone else uses this device' };

beforeEach(() => {
	props.onsignedout.mockReset();
	vi.mocked(logout).mockReset();
	vi.mocked(invalidateAll).mockClear();
});
afterEach(() => session.reset());

describe('SignOutUnsure', () => {
	it('says that it is not confirmed, and offers to try again', async () => {
		session.markSignOutUnconfirmed();
		const screen = await render(SignOutUnsure, props);
		await expect.element(screen.getByRole('alert').getByText(UNSURE)).toBeVisible();
		await expect.element(screen.getByRole('alert')).toHaveFocus();
		await expect
			.element(
				screen.getByText(
					'Check your connection, then try again before someone else uses this device.'
				)
			)
			.toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Try signing out again' }))
			.toBeVisible();
		await expect.element(screen.getByRole('link')).not.toBeInTheDocument();
	});

	it('says that the player is still signed in, with nothing of the account', async () => {
		session.apply({ status: 'signed_in', email: EMAIL });
		const screen = await render(SignOutUnsure, props);
		await expect.element(screen.getByRole('alert').getByText(STILL)).toBeVisible();
		await expect
			.element(screen.getByText('Sign out before someone else uses this device.'))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Stay signed in' }))
			.toHaveAttribute('href', '/');
		expect(document.body.textContent).not.toContain(UNSURE);
		expect(document.body.textContent).not.toContain(EMAIL);
	});

	it('moves focus to the notice when a try from there is lost', async () => {
		session.apply({ status: 'signed_in', email: EMAIL });
		vi.mocked(logout).mockImplementation(async () => {
			session.markSignOutUnconfirmed();
			throw new Error('no answer');
		});
		const screen = await render(SignOutUnsure, props);
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await expect.element(screen.getByRole('alert').getByText(UNSURE)).toBeVisible();
		await expect.element(screen.getByRole('alert')).toHaveFocus();
		expect(props.onsignedout).not.toHaveBeenCalled();
		// Pages that a hover loaded early are dropped.
		expect(invalidateAll).toHaveBeenCalledOnce();
	});

	it('goes on once a try worked', async () => {
		session.markSignOutUnconfirmed();
		vi.mocked(logout).mockImplementation(async () => session.apply({ status: 'signed_out' }));
		const screen = await render(SignOutUnsure, props);
		await screen.getByRole('button', { name: 'Try signing out again' }).click();
		await vi.waitFor(() => expect(props.onsignedout).toHaveBeenCalledOnce());
	});
});
