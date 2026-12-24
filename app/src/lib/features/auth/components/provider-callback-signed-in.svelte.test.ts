/**
 * The callback page's words for a player who is signed in, and its tab title (review finding 8,
 * frontend#765). A lost connect and a sign-in sent twice come back the same way. Made-up data only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '../session.svelte.js';
import ProviderCallback from './provider-callback.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

afterEach(() => session.reset());

const open = (error: string, error_process: string) =>
	render(ProviderCallback, { search: new URLSearchParams({ error, error_process }) });
const signedIn = () => session.apply({ status: 'signed_in', email: 'tamsin.vale@example.com' });

describe('signed in, after a sign-in that failed', () => {
	it.each([
		'unknown',
		'cancelled',
		'denied',
		'signup_closed',
		'permission_denied',
		'connected_other',
		'rate_limited',
		'made_up'
	])('%s claims no connect, and leads on in the app', async (code) => {
		signedIn();
		const screen = await open(code, 'login');
		await expect
			.element(screen.getByRole('link', { name: 'Go to Home' }))
			.toHaveAttribute('href', '/');
		await expect
			.element(screen.getByRole('link', { name: 'Password and security' }))
			.toHaveAttribute('href', '/profile/security');
		await expect.element(screen.getByText(/signed in to OPEN/)).toBeVisible();
		expect(screen.getByRole('link', { name: 'Go to sign in' }).elements()).toHaveLength(0);
		expect(screen.container.textContent).not.toMatch(/Nothing was connected|couldn't connect/);
	});

	it('keeps the words of a connect for a connect', async () => {
		signedIn();
		const screen = await open('cancelled', 'connect');
		await expect.element(screen.getByText('Nothing was connected.')).toBeVisible();
	});
});

it.each([
	['cancelled', 'connect', 'Nothing was connected · OPEN Pickleball'],
	['cancelled', 'login', 'You stopped the sign-in · OPEN Pickleball']
])('the tab names the problem for %s in a %s', async (code, process, title) => {
	session.apply({ status: 'signed_out' });
	await open(code, process);
	await expect.poll(() => document.title).toBe(title);
});
