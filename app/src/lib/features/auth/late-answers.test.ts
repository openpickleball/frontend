/**
 * A late answer to one account's request changes nothing for the next account signed in on the same
 * tab, or for the same player signed in again (frontend#609). Made-up addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { resetBootstrap } from './bootstrap';
import { deleteAccount, setForgetDeletedAccount } from './delete-account';
import { watchSameAccount } from './same-account';
import { session } from './session.svelte';
import { readSession } from './session-read';
import { watchSessionExpiry } from './session-watch';
import { logout } from './sign-out';

const { app, invalidateAll } = vi.hoisted(() => ({
	app: { refresh: null as null | (() => Promise<unknown>) },
	invalidateAll: vi.fn(async () => {})
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll }));
vi.mock('svelte', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	// `watchSameAccount` runs outside a component here, and stays mounted.
	onDestroy: vi.fn()
}));
// `watchSameAccount` uses the app's own client. Here it reads through the test's.
vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession: () => app.refresh!()
}));

const FIRST = 'quill@example.com';
const NEXT = 'wren@example.com';

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
type Answer = () => Response;
const signedOut: Answer = () => json(401, { status: 401, data: { flows: [{ id: 'login' }] } });
const signedInAs =
	(email: string): Answer =>
	() =>
		json(200, { status: 200, data: { user: { email } } });
const deleted: Answer = () => new Response(null, { status: 204 });
const refused: Answer = () => json(401, { code: 'unauthenticated', message: 'x', errors: [] });
const lost: Answer = () => {
	throw new TypeError('made-up lost connection');
};

type Name = 'delete' | 'signOut' | 'read' | 'player';

/** Ends every call that a test left waiting, so it can't reach the next one. */
const leftovers: (() => void)[] = [];

/** The real client. Each call waits until the test answers it. */
function waitingApi() {
	const waiting: Partial<Record<Name, (answer: Answer) => void>> = {};
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			const name: Name | null = request.url.includes('/accounts/me')
				? 'delete'
				: request.url.includes('/me/player')
					? 'player'
					: request.method === 'DELETE'
						? 'signOut'
						: request.url.endsWith('/auth/session')
							? 'read'
							: null;
			if (!name) return json(404, { code: 'not_found', message: 'x', errors: [] });
			const answer = await new Promise<Answer>((resolve) => (waiting[name] = resolve));
			return answer();
		},
		getCookies: () => 'csrftoken=made-up; __Secure-csrftoken=made-up'
	});
	leftovers.push(() => {
		for (const go of Object.values(waiting)) go?.(lost);
	});
	async function answer(name: Name, how: Answer) {
		await vi.waitFor(() => expect(waiting[name]).toBeDefined());
		const go = waiting[name]!;
		waiting[name] = undefined;
		go(how);
	}
	return { api, answer };
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
/** How a call ended. */
const end = (call: Promise<unknown>) =>
	call.then(
		(value) => value ?? 'done',
		() => 'threw'
	);

/** The first player signs out here and the next signs in, before the first one's answer. */
function nextPlayerSignsIn(email = NEXT) {
	session.apply({ status: 'signed_out' });
	session.apply({ status: 'signed_in', email });
}

const stops: (() => void)[] = [];
beforeEach(() => {
	resetBootstrap();
	invalidateAll.mockClear();
	session.reset();
	session.apply({ status: 'signed_in', email: FIRST });
});
afterEach(async () => {
	for (const stop of stops.splice(0)) stop();
	for (let i = 0; i < 3; i++) {
		for (const go of leftovers) go();
		await pause();
	}
	leftovers.length = 0;
	session.reset();
	resetBootstrap();
});

describe('a mark of who is signed in', () => {
	it('stays current while the same session goes on', () => {
		const mark = session.mark();
		session.apply({ status: 'signed_in', email: FIRST });
		session.mfaEnrolled = true;
		expect(session.isCurrent(mark)).toBe(true);
	});

	it.each([
		['another account signs in', () => nextPlayerSignsIn()],
		['the same player signs in again', () => nextPlayerSignsIn(FIRST)],
		['the account leaves', () => session.apply({ status: 'signed_out' })],
		['another account replaces it', () => session.apply({ status: 'signed_in', email: NEXT })]
	])('is old once %s', (_, change) => {
		const mark = session.mark();
		change();
		expect(session.isCurrent(mark)).toBe(false);
	});

	it('is old once someone signs in where nobody was', () => {
		session.apply({ status: 'signed_out' });
		const mark = session.mark();
		session.apply({ status: 'signed_in', email: NEXT });
		expect(session.isCurrent(mark)).toBe(false);
	});

	it('lets an old mark end nothing', () => {
		const mark = session.mark();
		nextPlayerSignsIn(FIRST);
		expect(session.expire(mark)).toBe(false);
		expect(session.isSignedIn).toBe(true);
		expect(session.expired).toBe(false);
		expect(session.expire(session.mark())).toBe(true);
		expect(session.isSignedIn).toBe(false);
		expect(session.expired).toBe(true);
	});
});

describe('the session watcher', () => {
	it.each([
		['another account', NEXT],
		['the same player again', FIRST]
	])('leaves %s signed in after a late 401', async (_, email) => {
		const { api, answer } = waitingApi();
		const onExpired = vi.fn();
		stops.push(watchSessionExpiry(onExpired, { api }));
		const late = end(api.open.GET('/api/v1/me/player'));
		await pause();
		nextPlayerSignsIn(email);
		await answer('player', refused);
		await late;
		expect(session.isSignedIn).toBe(true);
		expect(session.email).toBe(email);
		expect(session.expired).toBe(false);
		expect(onExpired).not.toHaveBeenCalled();
	});

	it('still ends the session a 401 belongs to', async () => {
		const { api, answer } = waitingApi();
		const onExpired = vi.fn();
		stops.push(watchSessionExpiry(onExpired, { api }));
		const call = end(api.open.GET('/api/v1/me/player'));
		await answer('player', refused);
		await call;
		expect(session.isSignedIn).toBe(false);
		expect(session.expired).toBe(true);
		expect(onExpired).toHaveBeenCalledOnce();
	});
});

describe('a session read', () => {
	it.each([
		['another account', NEXT],
		['the same player again', FIRST]
	])('sent before %s signed in is dropped', async (_, email) => {
		const { api, answer } = waitingApi();
		const read = readSession({ api });
		nextPlayerSignsIn(email);
		await answer('read', signedOut);
		expect(await read).toEqual({ status: 'dropped' });
		expect(session.isSignedIn).toBe(true);
		expect(session.email).toBe(email);
	});

	it('that names the first account does not bring it back over the next', async () => {
		const { api, answer } = waitingApi();
		const read = readSession({ api });
		nextPlayerSignsIn();
		await answer('read', signedInAs(FIRST));
		expect(await read).toEqual({ status: 'dropped' });
		expect(session.email).toBe(NEXT);
	});

	it('that asks whether it is the same account leaves a sign-in under way alone', async () => {
		const { api, answer } = waitingApi();
		app.refresh = async () => {
			const state = await readSession({ api });
			return state.status === 'dropped' ? { status: 'signed_out' } : state;
		};
		const { stillSameAccount } = watchSameAccount();
		const same = stillSameAccount();
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'pending_mfa', types: ['totp'] });
		await answer('read', signedOut);
		expect(await same).toBe(false);
		expect(session.status).toBe('pending_mfa');
		expect(session.expired).toBe(false);
	});
});

describe('a late answer to deleting the account', () => {
	it('leaves the next account signed in, and deletes only the unsent matches of the first', async () => {
		const forget = vi.fn();
		stops.push(setForgetDeletedAccount(forget));
		const { api, answer } = waitingApi();
		const gone = end(deleteAccount({ api }));
		nextPlayerSignsIn();
		await answer('delete', deleted);
		expect(await gone).toBe('deleted');
		expect(session.email).toBe(NEXT);
		expect(session.accountDeleted).toBeNull();
		expect(forget).toHaveBeenCalledExactlyOnceWith(FIRST);
	});

	it("leaves the next account's sign out that was not confirmed as it is", async () => {
		const forget = vi.fn();
		stops.push(setForgetDeletedAccount(forget));
		const { api, answer } = waitingApi();
		const gone = end(deleteAccount({ api }));
		nextPlayerSignsIn();
		const out = end(logout({ api }));
		await answer('signOut', lost);
		await out;
		expect(session.signOutUnconfirmed).toBe(true);
		await answer('delete', deleted);
		expect(await gone).toBe('deleted');
		expect(session.signOutUnconfirmed).toBe(true);
		expect(session.accountDeleted).toBeNull();
		expect(forget).toHaveBeenCalledExactlyOnceWith(FIRST);
	});

	it('still ends the account when nobody else signed in', async () => {
		const forget = vi.fn();
		stops.push(setForgetDeletedAccount(forget));
		const { api, answer } = waitingApi();
		const gone = end(deleteAccount({ api }));
		// The session ended here meanwhile, as a 401 from another call does.
		session.expire(session.mark());
		await answer('delete', deleted);
		expect(await gone).toBe('deleted');
		expect(session.accountDeleted).toBe('deleted');
		expect(forget).not.toHaveBeenCalled();
	});

	it('with a late 401 does not sign out the next account through the watcher', async () => {
		const { api, answer } = waitingApi();
		const onExpired = vi.fn();
		stops.push(watchSessionExpiry(onExpired, { api }));
		const gone = end(deleteAccount({ api }));
		await pause();
		nextPlayerSignsIn();
		await answer('delete', refused);
		expect(await gone).toBe('threw');
		expect(session.email).toBe(NEXT);
		expect(session.expired).toBe(false);
		expect(session.accountDeleted).toBeNull();
		expect(onExpired).not.toHaveBeenCalled();
	});
});
