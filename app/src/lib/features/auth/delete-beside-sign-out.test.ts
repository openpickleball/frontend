/**
 * Deleting the account while a sign out is out, or the other way round (frontend#652). The buttons
 * hold each other, and the service keeps these promises even so: an unclear deletion never ends or
 * hides a sign out, a deletion that worked wins, and neither reaches a later account. Made-up
 * addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { resetBootstrap } from './bootstrap';
import { deleteAccount } from './delete-account';
import { session } from './session.svelte';
import { logout } from './sign-out';

const EMAIL = 'quill@example.com';
const NEXT = 'wren@example.com';

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
type Answer = () => Response;
const signedOut: Answer = () => json(401, { status: 401, data: { flows: [{ id: 'login' }] } });
const signedIn: Answer = () => json(200, { status: 200, data: { user: { email: EMAIL } } });
const deleted: Answer = () => new Response(null, { status: 204 });
const refused: Answer = () => json(401, { code: 'unauthenticated', message: 'x', errors: [] });
const broken: Answer = () => json(503, { code: 'x', message: 'x', errors: [] });
const lost: Answer = () => {
	throw new TypeError('made-up lost connection');
};

/** Ends every call that a test left waiting, so it can't reach the next one. */
const leftovers: (() => void)[] = [];

/** The real client. Each call waits until the test answers it. */
function waitingApi() {
	const waiting: Record<string, ((answer: Answer) => void) | undefined> = {};
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			const name = request.url.includes('/accounts/me')
				? 'delete'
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
	async function answer(name: 'delete' | 'signOut' | 'read', how: Answer) {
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

beforeEach(() => {
	resetBootstrap();
	session.reset();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(async () => {
	for (let i = 0; i < 3; i++) {
		for (const end of leftovers) end();
		await pause();
	}
	leftovers.length = 0;
	session.reset();
	resetBootstrap();
});

describe('a deletion with an unclear answer', () => {
	it.each([
		['no answer', lost],
		['a 5xx', broken]
	])('leaves a sign out that is not confirmed as it is (%s)', async (_, how) => {
		const { api, answer } = waitingApi();
		const out = end(logout({ api }));
		const gone = end(deleteAccount({ api }));
		await answer('signOut', lost);
		await out;
		session.signOutNext = '/organizer/invites/made-up-key';
		await answer('delete', how);
		expect(await gone).toBe('threw');
		expect(session.signOutUnconfirmed).toBe(true);
		expect(session.signOutNext).toBe('/organizer/invites/made-up-key');
		expect(session.accountDeleted).toBeNull();
	});

	it('does not end the session while a sign out is out', async () => {
		const { api, answer } = waitingApi();
		const out = end(logout({ api }));
		const gone = end(deleteAccount({ api }));
		await answer('delete', broken);
		// It may ask who is signed in. The answer is older than the sign out's.
		await Promise.race([gone, answer('read', signedIn).catch(() => {})]);
		expect(await gone).toBe('threw');
		expect(session.isSignedIn).toBe(true);
		expect(session.accountDeleted).toBeNull();
		await answer('signOut', signedOut);
		await out;
		expect(session.status).toBe('signed_out');
		expect(session.accountDeleted).toBeNull();
	});

	it.each([
		['while the sign out is out', false],
		['after it was lost', true]
	])('then a 401 on the next try ends nothing, %s', async (_, over) => {
		const { api, answer } = waitingApi();
		const first = end(deleteAccount({ api }));
		await answer('delete', lost);
		await answer('read', signedIn);
		expect(await first).toBe('threw');

		const out = end(logout({ api }));
		const second = end(deleteAccount({ api }));
		if (over) {
			await answer('signOut', lost);
			await out;
		}
		await answer('delete', refused);
		expect(await second).toBe('threw');
		expect(session.accountDeleted).toBeNull();
		expect(session.isSignedIn).toBe(!over);
		expect(session.signOutUnconfirmed).toBe(over);
		if (!over) await answer('signOut', lost);
		await out;
	});
});

describe('a deletion that worked', () => {
	it.each([
		['works', signedOut],
		['is lost', lost]
	])('wins over a sign out that %s later, and opens Sign in only then', async (_, how) => {
		const { api, answer } = waitingApi();
		const out = end(logout({ api }));
		const gone = end(deleteAccount({ api }));
		await answer('delete', deleted);
		await pause();
		// Until the sign out is over, nobody else can sign in here for it to reach.
		expect(session.isSignedIn).toBe(true);
		await answer('signOut', how);
		expect(await gone).toBe('deleted');
		await out;
		expect(session.status).toBe('signed_out');
		expect(session.accountDeleted).toBe('deleted');
		expect(session.signOutUnconfirmed).toBe(false);
		expect(session.signingOut).toBe(false);
	});

	it('leaves nothing unconfirmed after a sign out that was lost first', async () => {
		const { api, answer } = waitingApi();
		const gone = end(deleteAccount({ api }));
		const out = end(logout({ api }));
		await answer('signOut', lost);
		await out;
		await answer('delete', deleted);
		expect(await gone).toBe('deleted');
		expect(session.accountDeleted).toBe('deleted');
		expect(session.signOutUnconfirmed).toBe(false);
	});
});

it.each([
	['worked', deleted],
	['got no answer', lost]
])('a late deletion that %s leaves the next account signed in', async (_, how) => {
	const { api, answer } = waitingApi();
	const gone = end(deleteAccount({ api }));
	const out = end(logout({ api }));
	await answer('signOut', signedOut);
	await out;
	session.apply({ status: 'signed_in', email: NEXT });
	await answer('delete', how);
	await Promise.race([
		gone,
		answer('read', () => json(200, { status: 200, data: { user: { email: NEXT } } })).catch(
			() => {}
		)
	]);
	await gone;
	expect(session.email).toBe(NEXT);
	expect(session.accountDeleted).toBeNull();
});

it('a listener that throws does not leave the sign out under way', async () => {
	const { api, answer } = waitingApi();
	const stop = session.onLeaveSignedIn(() => {
		throw new Error('made-up');
	});
	const out = end(logout({ api }));
	await answer('signOut', signedOut);
	await out;
	stop();
	expect(session.signingOut).toBe(false);
});
