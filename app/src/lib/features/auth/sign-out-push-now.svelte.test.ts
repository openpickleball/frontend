/**
 * The sentence about notifications beside "Stay signed in" is true only while push is off
 * (frontend#652): the browser can fail to unsubscribe, and then push is on again after a reload.
 * The flag counts only as its own parameter in the address.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import SignOutUnsure from './components/sign-out-unsure.svelte';
import { logout } from './services.js';
import { session } from './session.svelte.js';
import { setPushSource, signOut } from './sign-out-flow.svelte.js';

vi.mock('./services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const where = vi.hoisted(() => ({ url: new URL('http://localhost/account/sign-out') }));
vi.mock('$app/state', () => ({ page: where }));

const OFF = 'Notifications are now off on this device. You can allow them again in Settings.';
const at = (path: string) => new URL(path, 'http://localhost');

let push = $state(false);
let stop: () => void;
beforeEach(() => {
	push = false;
	stop = setPushSource(() => push);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(() => {
	stop();
	session.reset();
});

it('follows whether push is on now', async () => {
	where.url = at('/account/sign-out?push=off');
	const screen = await render(SignOutUnsure);
	await expect.element(screen.getByText(OFF)).toBeVisible();
	push = true;
	await expect.element(screen.getByText(OFF), { timeout: 1000 }).not.toBeInTheDocument();
});

it.each(['?push=offline', '?nopush=off'])('is not there for %s', async (search) => {
	where.url = at('/account/sign-out' + search);
	const screen = await render(SignOutUnsure);
	await expect.element(screen.getByRole('link', { name: 'Stay signed in' })).toBeVisible();
	expect(screen.container.textContent).not.toContain(OFF);
});

it.each(['?push=offline', '?nopush=off'])('a lost try does not carry on %s', async (search) => {
	vi.mocked(logout).mockRejectedValue(new Error('no answer'));
	await signOut(at('/account/sign-out' + search));
	expect(vi.mocked(goto).mock.lastCall?.[0]).toBe('/account/sign-out');
});
