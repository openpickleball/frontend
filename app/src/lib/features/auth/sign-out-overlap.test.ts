/**
 * Two sign outs at once (frontend#652), as when a player leaves the page of a slow one and presses
 * Sign out somewhere else. They are one sign out, so nothing of the first is left to reach the next
 * account. Made-up addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { session } from './session.svelte';
import { logout, onSignOut } from './sign-out';

const NEXT = 'wren@example.com';

const signedOut = () =>
	new Response(JSON.stringify({ status: 401, data: { flows: [{ id: 'login' }] } }), {
		status: 401,
		headers: { 'Content-Type': 'application/json' }
	});
const lost = (): Response => {
	throw new TypeError('made-up lost connection');
};

beforeEach(() => {
	session.reset();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(() => session.reset());

it.each([
	['works', signedOut],
	['is lost', lost]
])('are one, and the next account stays signed in when the slow one %s', async (_, how) => {
	let finish = () => {};
	const slow = new Promise<void>((resolve) => (finish = resolve));
	let sent = 0;
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async () => {
			sent += 1;
			if (sent > 1) return signedOut();
			await slow;
			return how();
		},
		getCookies: () => 'csrftoken=made-up; __Secure-csrftoken=made-up'
	});
	const cleanUp = vi.fn();
	const stop = onSignOut(cleanUp);

	const first = logout({ api }).catch(() => {});
	const second = logout({ api }).catch(() => {});
	// The next player signs in as soon as the second press is over.
	const next = second.then(() => session.apply({ status: 'signed_in', email: NEXT }));
	await new Promise((resolve) => setTimeout(resolve, 20));
	finish();
	await Promise.all([first, next]);
	stop();

	expect(session.email).toBe(NEXT);
	expect(session.signOutUnconfirmed).toBe(false);
	expect(sent).toBe(1);
	expect(cleanUp).toHaveBeenCalledOnce();
});
