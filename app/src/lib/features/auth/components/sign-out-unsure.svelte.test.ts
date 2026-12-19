/** What the notice says after a sign out that was not confirmed (frontend#652). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { logout } from '../services.js';
import { session } from '../session.svelte.js';
import SignOutUnsure from './sign-out-unsure.svelte';

vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/sign-out') } }));

const HERE = '/account/sign-out';
const EMAIL = 'quill@example.com';
const UNSURE = "We couldn't confirm that you're signed out.";
const STILL = "You're still signed in.";
const props = { before: 'someone else uses this device' };

beforeEach(() => {
	vi.mocked(logout).mockReset();
	vi.mocked(goto).mockClear();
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
			session.beginSignOut();
			session.markSignOutUnconfirmed();
			session.endSignOut();
			throw new Error('no answer');
		});
		const screen = await render(SignOutUnsure, props);
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await expect.element(screen.getByRole('alert').getByText(UNSURE)).toBeVisible();
		await expect.element(screen.getByRole('alert')).toHaveFocus();
		// Pages that a hover loaded, or that are still opening, are dropped.
		expect(vi.mocked(goto).mock.calls).toEqual([
			[HERE, { replaceState: true, reset: false, invalidateAll: true }]
		]);
	});

	it('goes on once a try worked', async () => {
		session.markSignOutUnconfirmed();
		vi.mocked(logout).mockImplementation(async () => session.apply({ status: 'signed_out' }));
		const screen = await render(SignOutUnsure, props);
		await screen.getByRole('button', { name: 'Try signing out again' }).click();
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([
				['/account/login', expect.objectContaining({ replaceState: true })]
			])
		);
	});
});
