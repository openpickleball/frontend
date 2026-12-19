/**
 * Sign out in the updated terms notice, above an organizer's or a club's invite (frontend#517, frontend#518): the invite may
 * be for another account of the same person, so it goes along to Sign in. A link request still does
 * not, because it belongs to the account that opened it. Made-up values only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { logout, signOutWarning } from '../services.js';
import SignOutButton from './sign-out-button.svelte';

vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const before = window.location.href;
const at = (path: string) => window.history.replaceState(window.history.state, '', path);

beforeEach(() => {
	vi.mocked(goto).mockReset().mockResolvedValue(undefined);
	vi.mocked(logout).mockReset().mockResolvedValue();
	vi.mocked(signOutWarning).mockReturnValue(null);
});
afterEach(() => at(before));

it.each([
	[
		'an invite, and keeps it',
		'/organizer/invites/made-up-key',
		`/account/login?next=${encodeURIComponent('/organizer/invites/made-up-key')}`
	],
	[
		"a club's invite, and keeps it",
		'/clubs/invites/made-up-key',
		`/account/login?next=${encodeURIComponent('/clubs/invites/made-up-key')}`
	],
	['a link request, and drops it', '/link/consent?request=made-up', '/account/login']
])('goes to Sign in from %s, in place of the page', async (_, path, to) => {
	const screen = await render(SignOutButton);
	at(path);
	(screen.getByRole('button', { name: 'Sign out' }).element() as HTMLElement).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	expect(vi.mocked(goto).mock.calls[0]).toEqual([
		to,
		expect.objectContaining({ replaceState: true })
	]);
});
