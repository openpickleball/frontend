/**
 * A two-factor page that opens takes the account state's read of the authenticators (frontend#864):
 * once, for the same account, and never after a change. Made-up addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi, type Api } from '#lib/api/index.js';

const LIST = '/_allauth/browser/v1/account/authenticators';
const TOTP = { status: 200, data: [{ type: 'totp', created_at: 1_790_000_000 }] };
const NONE = { status: 200, data: [] };

type Sent = { answer: (status: number, json?: unknown) => void; lose: () => void };
let lists: Sent[];
let api: Api;
let auth: typeof import('./account-state.js');
let two: typeof import('./two-factor.js');
let session: (typeof import('./session.svelte.js'))['session'];
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(async () => {
	// Whether the app has opened is kept for the life of the tab.
	vi.resetModules();
	auth = await import('./account-state.js');
	two = await import('./two-factor.js');
	({ session } = await import('./session.svelte.js'));
	lists = [];
	const json = (status: number, value: unknown) =>
		new Response(JSON.stringify(value ?? {}), {
			status,
			headers: { 'content-type': 'application/json' }
		});
	api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up',
		fetch: ((request: Request) => {
			if (new URL(request.url).pathname !== LIST) return Promise.resolve(json(200, []));
			return new Promise<Response>((resolve, reject) => {
				lists.push({
					answer: (status, value) => resolve(json(status, value)),
					lose: () => reject(new TypeError('Failed to fetch'))
				});
			});
		}) as typeof fetch
	});
	session.apply({ status: 'signed_in', email: 'odile@example.com' });
});
afterEach(() => session.reset());

it('joins the read while it is out', async () => {
	const state = auth.loadAccountState({ api });
	const page = two.listAuthenticators({ api, opening: true });
	auth.appOpened();
	await settled();
	expect(lists).toHaveLength(1);
	lists[0].answer(200, TOTP);
	expect((await page).totp).not.toBeNull();
	await state;
	expect(session.mfaEnrolled).toBe(true);
});

it('takes an answer that came before the first page mounted, once', async () => {
	const state = auth.loadAccountState({ api });
	await settled();
	lists[0].answer(200, TOTP);
	await state;
	expect((await two.listAuthenticators({ api, opening: true })).totp).not.toBeNull();
	expect(lists).toHaveLength(1);
	void two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(2);
});

it('a page opened later reads for itself', async () => {
	const state = auth.loadAccountState({ api });
	await settled();
	lists[0].answer(200, TOTP);
	await state;
	auth.appOpened();
	await settled();
	void two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(2);
});

it('Try again and a read after a change ask again', async () => {
	void auth.loadAccountState({ api });
	void two.listAuthenticators({ api });
	await settled();
	expect(lists).toHaveLength(2);
});

it('is not taken after two-factor changed here', async () => {
	void auth.loadAccountState({ api });
	session.mfaEnrolled = true;
	void two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(2);
});

it('is never taken by another account, or after a sign out began', async () => {
	void auth.loadAccountState({ api });
	session.apply({ status: 'signed_in', email: 'tove@example.com' });
	const tove = two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(2);
	lists[0].answer(200, TOTP);
	lists[1].answer(200, NONE);
	expect((await tove).totp).toBeNull();
	await settled();
	expect(session.mfaEnrolled).toBe(false);

	void auth.loadAccountState({ api });
	session.beginSignOut();
	void two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(4);
});

it('gives a signed-out page nothing, and leaves its session alone', async () => {
	void auth.loadAccountState({ api });
	const page = two.listAuthenticators({ api, opening: true });
	page.catch(() => {});
	await settled();
	session.apply({ status: 'signed_out' });
	lists[0].answer(200, TOTP);
	await expect(page).rejects.toMatchObject({ kind: 'unauthenticated' });
	expect(session.mfaEnrolled).toBeNull();
});

it.each([
	['network', (one: Sent) => one.lose()],
	['server', (one: Sent) => one.answer(500)]
] as const)(
	'a shared read that fails says it was %s, and is not taken again',
	async (kind, end) => {
		const state = auth.loadAccountState({ api });
		const page = two.listAuthenticators({ api, opening: true });
		page.catch(() => {});
		await settled();
		end(lists[0]);
		await expect(page).rejects.toMatchObject({ kind });
		await state;
		void two.listAuthenticators({ api });
		await settled();
		expect(lists).toHaveLength(2);
	}
);

it('a failure from before the page mounted is not taken', async () => {
	const state = auth.loadAccountState({ api });
	await settled();
	lists[0].answer(500);
	await state;
	void two.listAuthenticators({ api, opening: true });
	await settled();
	expect(lists).toHaveLength(2);
});
