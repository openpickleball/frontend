/**
 * A sign out the backend did not confirm goes to the sign-out page, never to Sign in
 * (frontend#652). Made-up values only.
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
const INVITE = '/organizer/invites/made-up-key';
const AUTHORIZE = '/oauth/authorize/?state=made-up';
const next = (to: string) => `?next=${encodeURIComponent(to)}`;

beforeEach(() => {
	vi.mocked(goto).mockReset().mockResolvedValue(undefined);
	vi.mocked(logout).mockReset().mockRejectedValue(new Error('no answer'));
	vi.mocked(signOutWarning).mockReturnValue(null);
});
afterEach(() => at(before));

async function signOutAt(path: string) {
	const screen = await render(SignOutButton);
	at(path);
	(screen.getByRole('button', { name: 'Sign out' }).element() as HTMLElement).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	return vi.mocked(goto).mock.calls[0];
}

it('goes to the sign-out page', async () => {
	expect(await signOutAt('/settings')).toEqual([
		'/account/sign-out',
		expect.objectContaining({ replaceState: false })
	]);
});

it.each([
	['an invite, and keeps it', INVITE, `/account/sign-out${next(INVITE)}`],
	[
		'the Continue page, and keeps its address',
		`/link/continue${next(AUTHORIZE)}`,
		`/account/sign-out${next(AUTHORIZE)}`
	],
	['a link request, and drops it', '/link/consent?request=made-up', '/account/sign-out']
])('takes the place of %s', async (_, path, to) => {
	expect(await signOutAt(path)).toEqual([to, expect.objectContaining({ replaceState: true })]);
});
