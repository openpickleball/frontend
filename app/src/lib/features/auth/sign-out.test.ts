/**
 * Signing out waits for the clean-up on this device, and only the backend's answer says that a
 * player is signed out (frontend#652). Made-up addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { bootstrap, resetBootstrap } from './bootstrap';
import { endDeletedAccount } from './delete-account';
import { session } from './session.svelte';
import { logout, onSignOut, runSignOutListeners } from './sign-out';

const EMAIL = 'quill@example.com';

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
const flows = (...list: object[]) => json(401, { status: 401, data: { flows: list } });
const signedOut = () => flows({ id: 'login' });
const signedIn = () => json(200, { status: 200, data: { user: { email: EMAIL } } });
const lost = () => {
	throw new TypeError('made-up lost connection');
};

/** The real client, with every call answered by `answer`. */
function apiThat(answer: () => Response) {
	const fetch = vi.fn(async () => answer());
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch,
		getCookies: () => 'csrftoken=made-up; __Secure-csrftoken=made-up'
	});
	return { api, fetch };
}

const stops: (() => void)[] = [];
const listen = (listener: (email: string | null) => unknown) => stops.push(onSignOut(listener));

beforeEach(() => {
	vi.useFakeTimers();
	resetBootstrap();
	session.reset();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => {
	for (const stop of stops.splice(0)) stop();
	vi.useRealTimers();
	session.reset();
});

describe('what the backend answered', () => {
	it('is signed out, and confirmed, on the signed-out session', async () => {
		await logout(apiThat(signedOut));
		expect(session.status).toBe('signed_out');
		expect(session.signOutUnconfirmed).toBe(false);
		expect(session.signedOutHere).toBe(true);
	});

	it('is a sign out here only once a try is confirmed', async () => {
		await expect(logout(apiThat(lost))).rejects.toBeDefined();
		expect(session.signedOutHere).toBe(false);
		await logout(apiThat(signedOut));
		expect(session.signedOutHere).toBe(true);
	});

	it('is no sign out here when the session ended or the account was deleted', () => {
		session.expire(session.mark());
		expect(session.signedOutHere).toBe(false);
		session.apply({ status: 'signed_in', email: EMAIL });
		session.markDeleted();
		expect(session.signedOutHere).toBe(false);
	});

	it.each([
		['no answer', lost],
		['a 500', () => json(500, {})],
		['a 503', () => json(503, {})],
		['a 403', () => json(403, {})],
		['a 429', () => json(429, {})],
		['a session that is still signed in', signedIn],
		['a login that waits for its code', () => flows({ id: 'mfa_authenticate', is_pending: true })],
		['a sign-up that waits for its email', () => flows({ id: 'verify_email', is_pending: true })]
	])('is not confirmed after %s, and this device forgets the account', async (_, answer) => {
		await expect(logout(apiThat(answer))).rejects.toBeDefined();
		expect(session.status).toBe('signed_out');
		expect(session.email).toBeNull();
		expect(session.signOutUnconfirmed).toBe(true);
	});

	it('is confirmed by a later try that works', async () => {
		await expect(logout(apiThat(lost))).rejects.toBeDefined();
		await logout(apiThat(signedOut));
		expect(session.signOutUnconfirmed).toBe(false);
	});
});

describe('signOutUnconfirmed', () => {
	it('ends with the next answer about the session, and with a reset', () => {
		session.markSignOutUnconfirmed();
		expect(session.signOutUnconfirmed).toBe(true);
		session.apply({ status: 'signed_in', email: EMAIL });
		expect(session.signOutUnconfirmed).toBe(false);
		session.markSignOutUnconfirmed();
		session.reset();
		expect(session.signOutUnconfirmed).toBe(false);
	});

	it('tells what waits for this account to leave', () => {
		const left = vi.fn();
		stops.push(session.onLeaveSignedIn(left));
		session.markSignOutUnconfirmed();
		expect(left).toHaveBeenCalledOnce();
	});

	it('is not undone by reading the session again: only a try confirms it', async () => {
		// The first read of this page failed, so the next page would read the session once more.
		await bootstrap(apiThat(lost));
		session.markSignOutUnconfirmed();
		const { api, fetch } = apiThat(signedIn);
		await bootstrap({ api });
		expect(fetch).not.toHaveBeenCalled();
		expect(session.isSignedIn).toBe(false);
		expect(session.signOutUnconfirmed).toBe(true);
	});
});

describe('the clean-up on this device', () => {
	/** What the session was once the clean-up ended, and a logout that is not over yet. */
	function slow(answer: () => Response) {
		let finish = () => {};
		listen(() => new Promise<void>((resolve) => (finish = resolve)));
		const { api, fetch } = apiThat(answer);
		const over = vi.fn();
		void logout({ api }).then(over, over);
		return { fetch, over, finish: () => finish() };
	}

	it.each([
		['worked', signedOut, false],
		['was lost', lost, true]
	])('ends before the player looks signed out when the call %s', async (_, answer, unconfirmed) => {
		const { fetch, over, finish } = slow(answer);
		await vi.advanceTimersByTimeAsync(2000);
		expect(fetch).toHaveBeenCalled();
		expect(over).not.toHaveBeenCalled();
		expect(session.isSignedIn).toBe(true);
		finish();
		await vi.advanceTimersByTimeAsync(0);
		expect(over).toHaveBeenCalled();
		expect(session.status).toBe('signed_out');
		expect(session.signOutUnconfirmed).toBe(unconfirmed);
	});

	it.each([
		['worked', signedOut],
		['was lost', lost]
	])('holds the sign out for 3 seconds at most when the call %s', async (_, answer) => {
		slow(answer);
		await vi.advanceTimersByTimeAsync(2999);
		expect(session.isSignedIn).toBe(true);
		await vi.advanceTimersByTimeAsync(1);
		expect(session.status).toBe('signed_out');
	});

	it('does not stop the sign out when it fails', async () => {
		const heard: (string | null)[] = [];
		listen(() => {
			throw new Error('storage is blocked');
		});
		listen(() => Promise.reject(new Error('storage is blocked')));
		listen((email) => heard.push(email));
		await logout(apiThat(signedOut));
		expect(session.status).toBe('signed_out');
		expect(session.signOutUnconfirmed).toBe(false);
		expect(heard).toEqual([EMAIL]);
	});

	it('starts at once for every listener, and never rejects', async () => {
		const heard: string[] = [];
		listen(() => {
			heard.push('first');
			return Promise.reject(new Error('storage is blocked'));
		});
		listen(() => heard.push('second'));
		const ended = runSignOutListeners(EMAIL);
		expect(heard).toEqual(['first', 'second']);
		await expect(ended).resolves.toBeUndefined();
	});

	it('leaves no timer behind once it ended', async () => {
		listen(() => Promise.resolve());
		await runSignOutListeners(EMAIL);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('does not hold a deleted account', () => {
		listen(() => new Promise(() => {}));
		endDeletedAccount(EMAIL);
		expect(session.status).toBe('signed_out');
		expect(session.accountDeleted).toBe('deleted');
	});
});
