/** A lost sign out turned push off on this device, and the choice to stay says so (frontend#652). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import SignOutUnsure from './components/sign-out-unsure.svelte';
import { logout } from './services.js';
import { session } from './session.svelte.js';
import { setPushSource, signOut } from './sign-out-flow.svelte.js';

vi.mock('./services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const where = vi.hoisted(() => ({ url: new URL('http://localhost/settings') }));
vi.mock('$app/state', () => ({ page: where }));

const OFF = 'Notifications are now off on this device. You can allow them again in Settings.';
const INVITE = '/organizer/invites/made-up-key';
const INVITE_NEXT = `/account/sign-out?next=${encodeURIComponent(INVITE)}`;
const lost = () => vi.mocked(logout).mockRejectedValue(new Error('no answer'));
const at = (path: string) => new URL(path, 'http://localhost');
const wentTo = () => vi.mocked(goto).mock.lastCall?.[0];

let pushOn = false;
let stop: () => void;
beforeEach(() => {
	pushOn = false;
	stop = setPushSource(() => pushOn);
	vi.mocked(goto).mockClear();
	vi.mocked(logout).mockReset();
});
afterEach(() => {
	stop();
	session.reset();
});

it('marks the address of a lost try only when push was on before it', async () => {
	lost();
	await signOut(at(INVITE));
	expect(wentTo()).toBe(INVITE_NEXT);
	// The sign out itself turns it off.
	pushOn = true;
	vi.mocked(logout).mockImplementation(async () => {
		pushOn = false;
		throw new Error('no answer');
	});
	await signOut(at('/settings'));
	expect(wentTo()).toBe('/account/sign-out?push=off');
	pushOn = true;
	await signOut(at(INVITE));
	expect(wentTo()).toBe(`${INVITE_NEXT}&push=off`);
});

it('keeps the mark after another lost try, and drops it once a try worked', async () => {
	lost();
	await signOut(at('/account/sign-out?push=off'));
	expect(wentTo()).toBe('/account/sign-out?push=off');
	vi.mocked(logout).mockResolvedValue();
	await signOut(at('/account/sign-out?push=off'));
	expect(wentTo()).toBe('/account/login');
});

it.each([
	['/account/sign-out?push=off', true],
	['/account/sign-out', false]
])('beside Stay signed in on %s', async (path, says) => {
	where.url = at(path);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(SignOutUnsure);
	await expect.element(screen.getByRole('link', { name: 'Stay signed in' })).toBeVisible();
	expect(screen.container.textContent?.includes(OFF)).toBe(says);
});
