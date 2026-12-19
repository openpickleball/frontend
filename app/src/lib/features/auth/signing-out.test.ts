/**
 * What must not end or undo a sign out while it is under way, or after it (frontend#652): a 401 from
 * another call, and a session read that was already out. Made-up addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { resetBootstrap } from './bootstrap';
import { watchSameAccount } from './same-account';
import { session } from './session.svelte';
import { refreshSession } from './session-read';
import { watchSessionExpiry } from './session-watch';
import { logout, onSignOut } from './sign-out';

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

const EMAIL = 'quill@example.com';

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
const signedOut = () => json(401, { status: 401, data: { flows: [{ id: 'login' }] } });
const signedIn = () => json(200, { status: 200, data: { user: { email: EMAIL } } });

type Answer = () => Response;
const lost: Answer = () => {
	throw new TypeError('made-up lost connection');
};

/** The real client. Reading the session and signing out wait until the test answers them. */
function waitingApi() {
	const waiting: Record<string, (answer: Answer) => void> = {};
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			if (request.url.includes('/api/v1/')) return json(401, { code: 'unauthenticated' });
			const answer = await new Promise<Answer>((resolve) => (waiting[request.method] = resolve));
			return answer();
		},
		getCookies: () => 'csrftoken=made-up; __Secure-csrftoken=made-up'
	});
	async function answer(method: 'GET' | 'DELETE', how: Answer) {
		await vi.waitFor(() => expect(waiting[method]).toBeDefined());
		waiting[method](how);
		delete waiting[method];
	}
	return { api, answer };
}

/** A logout whose outcome the test looks at in the session. */
const signOut = (api: ReturnType<typeof waitingApi>['api']) => logout({ api }).catch(() => {});

const stops: (() => void)[] = [];
beforeEach(() => {
	resetBootstrap();
	invalidateAll.mockClear();
	session.reset();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => {
	for (const stop of stops.splice(0)) stop();
	session.reset();
});

describe('a 401 from another call during a sign out', () => {
	it.each([
		['while the sign out is out', false],
		['while the clean-up runs', true]
	])('does not end the session early, %s', async (_, answered) => {
		const { api, answer } = waitingApi();
		const onExpired = vi.fn();
		stops.push(watchSessionExpiry(onExpired, { api }));
		let finish = () => {};
		stops.push(onSignOut(() => new Promise<void>((resolve) => (finish = resolve))));
		const over = signOut(api);
		if (answered) await answer('DELETE', signedOut);

		await api.open.GET('/api/v1/me/player');
		expect(session.isSignedIn).toBe(true);
		expect(onExpired).not.toHaveBeenCalled();

		if (!answered) await answer('DELETE', signedOut);
		finish();
		await over;
		expect(session.status).toBe('signed_out');
		// The player signed out, so Sign in must not say that the session ended by itself.
		expect(session.expired).toBe(false);
	});
});

describe('a session read that was out', () => {
	it.each([
		['confirmed', signedOut, false],
		['not confirmed', lost, true]
	])(
		'does not bring the account back after a sign out that was %s',
		async (_, how, unconfirmed) => {
			const { api, answer } = waitingApi();
			const read = refreshSession({ api });
			const over = signOut(api);
			await answer('DELETE', how);
			await over;
			await answer('GET', signedIn);
			expect(await read).toEqual({ status: 'signed_out' });
			expect(session.status).toBe('signed_out');
			expect(session.signOutUnconfirmed).toBe(unconfirmed);
		}
	);

	it('changes nothing when it answers during the sign out', async () => {
		const { api, answer } = waitingApi();
		const read = refreshSession({ api });
		const over = signOut(api);
		await answer('GET', signedOut);
		await read;
		expect(session.isSignedIn).toBe(true);
		await answer('DELETE', lost);
		await over;
		expect(session.signOutUnconfirmed).toBe(true);
	});

	it('that began during the sign out does not bring the account back either', async () => {
		const { api, answer } = waitingApi();
		const over = signOut(api);
		const read = refreshSession({ api });
		await answer('DELETE', lost);
		await over;
		await answer('GET', signedIn);
		await read;
		expect(session.isSignedIn).toBe(false);
		expect(session.signOutUnconfirmed).toBe(true);
	});

	it.each([
		['signed in', signedIn],
		['signed out', signedOut]
	])('is no go for a change, and leaves the notice, when it says %s', async (_, how) => {
		const { api, answer } = waitingApi();
		app.refresh = () => refreshSession({ api });
		const { stillSameAccount } = watchSameAccount();
		const same = stillSameAccount();
		const over = signOut(api);
		await answer('DELETE', lost);
		await over;
		await answer('GET', how);
		expect(await same).toBe(false);
		expect(session.isSignedIn).toBe(false);
		expect(session.signOutUnconfirmed).toBe(true);
		expect(session.expired).toBe(false);
	});

	it('is taken as before when nobody signed out meanwhile', async () => {
		const { api, answer } = waitingApi();
		await Promise.all([signOut(api), answer('DELETE', signedOut)]);
		const read = refreshSession({ api });
		await answer('GET', signedIn);
		expect(await read).toEqual({ status: 'signed_in', email: EMAIL });
		expect(session.isSignedIn).toBe(true);
	});
});
