/**
 * One read of `GET me/player` is shared while it is out (frontend#864), and never with another
 * account, a signed-out page, or a call that must see something newer. Made-up players only.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApi, isAppError, type Api } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { EmailSettingsStore } from './email-settings-store.svelte.js';
import { createMyCode, type MyCode } from './my-code.svelte.js';
import { forgetOwnPlayerRead } from './own-player-read.js';
import { PageOwner } from './page-owner.svelte.js';
import { ProfileStore } from './profile-store.svelte.js';
import {
	fetchMyEmails,
	fetchMyPlayer,
	fetchMyProfile,
	fetchMySettings,
	removeMyPicture,
	updateMyEmail
} from './services.js';
import { SettingsStore } from './settings-store.svelte.js';

const ODILE = buildCode('player', '4RWN8TQ');
const TOVE = buildCode('player', '9HJD3XK');

const body = (code: string, recorded = true) => ({
	code,
	display_name: 'Odile Varnum',
	first_name: 'Odile',
	gender_division: 'womens',
	city: '',
	region: '',
	birth_year: 1988,
	birth_month: 3,
	picture: null,
	picture_upload_allowed: false,
	name_format_locked: false,
	recorded_match_emails: recorded,
	rating_change_emails: true,
	privacy: { name_format: 'full' }
});

type Sent = {
	method: string;
	path: string;
	answer: (status: number, json?: unknown) => void;
	lose: () => void;
};

let sent: Sent[];
let api: Api;
let mine: MyCode;
const reads = () => sent.filter((one) => one.method === 'GET' && one.path === '/api/v1/me/player');
/** Let everything that waits for an answer run, timers of 0 included. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

const signIn = (email: string) => session.apply({ status: 'signed_in', email });

beforeEach(() => {
	sent = [];
	api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up',
		fetch: ((request: Request) =>
			new Promise<Response>((resolve, reject) => {
				sent.push({
					method: request.method,
					path: new URL(request.url).pathname,
					answer: (status, json) =>
						resolve(
							status === 204
								? new Response(null, { status })
								: new Response(JSON.stringify(json ?? {}), {
										status,
										headers: { 'content-type': 'application/json' }
									})
						),
					lose: () => reject(new TypeError('Failed to fetch'))
				});
			})) as typeof fetch
	});
	mine = createMyCode({
		fetchMyPlayer: (options) => fetchMyPlayer({ api, ...options }),
		fetchMySignupDetails: async () => 'none'
	});
	signIn('odile@example.com');
});
afterEach(() => {
	forgetOwnPlayerRead();
	session.reset();
});

const owner = (code = ODILE, asked = false) =>
	new PageOwner({
		code: () => code,
		asked: () => asked,
		known: () => null,
		account: () => session.email,
		fetchMyPlayer: (options) => fetchMyPlayer({ api, ...options }),
		isOwnPlayer: async () => false
	});

describe('one read while it is out', () => {
	it('is shared by the nav, a page and the settings', async () => {
		const page = owner();
		const emails = new EmailSettingsStore({
			fetchMyEmails: (options) => fetchMyEmails({ api, ...options })
		});
		const all = [page.find(), emails.load(), mine.peek()];
		await settled();
		expect(reads()).toHaveLength(1);
		reads()[0].answer(200, body(ODILE));
		await Promise.all(all);
		expect(page.viewer).toBe(ODILE);
		expect(emails.emails).toEqual({ recorded_match_emails: true, rating_change_emails: true });
		expect(mine.code).toBe(ODILE);
	});

	it('load() joins a peek(), and says what a missing player needs, which peek() never does', async () => {
		const peeked = mine.peek();
		const other = createMyCode({
			fetchMyPlayer: (options) => fetchMyPlayer({ api, ...options }),
			fetchMySignupDetails: async () => 'none'
		});
		const loaded = other.load();
		await settled();
		expect(reads()).toHaveLength(1);
		reads()[0].answer(404, { code: 'not_found', message: 'x', errors: [] });
		await Promise.all([peeked, loaded]);
		expect(mine.status).toBe('idle');
		expect(other.status).toBe('needs-details');
		expect(sent.every((one) => one.method === 'GET')).toBe(true);
	});

	it.each([
		[
			'Profile visibility',
			() => new SettingsStore({ fetchMySettings: (o) => fetchMySettings({ api, ...o }) })
		],
		[
			'Profile details',
			() =>
				new ProfileStore({
					fetchMyProfile: (o) => fetchMyProfile({ api, ...o }),
					account: () => session.email
				})
		]
	])('%s takes the answer that found the code', async (_, make) => {
		const store = make();
		const loaded = mine.load().then(() => store.load());
		await settled();
		reads()[0].answer(200, body(ODILE));
		await loaded;
		expect(store.status).toBe('ready');
		expect(reads()).toHaveLength(1);
	});

	it('is over once the page has its answer', async () => {
		const first = fetchMyPlayer({ api });
		await settled();
		reads()[0].answer(200, body(ODILE));
		await first;
		await settled();
		void fetchMyPlayer({ api });
		await settled();
		expect(reads()).toHaveLength(2);
	});
});

describe('another account, or none', () => {
	it('never gets the read of the account that left', async () => {
		const old = fetchMyPlayer({ api });
		old.catch(() => {});
		await settled();
		signIn('tove@example.com');
		const next = owner(TOVE);
		const found = next.find();
		await settled();
		expect(reads()).toHaveLength(2);
		// The old answer comes first, then last.
		reads()[0].answer(200, body(ODILE));
		await expect(old).rejects.toMatchObject({ kind: 'unauthenticated' });
		expect(next.viewer).toBeNull();
		reads()[1].answer(200, body(TOVE));
		await found;
		expect(next.viewer).toBe(TOVE);
	});

	it('a late answer after a switch does not replace the new account in the nav', async () => {
		const peeked = mine.peek();
		await settled();
		mine.reset();
		signIn('tove@example.com');
		const again = mine.peek();
		await settled();
		reads()[1].answer(200, body(TOVE));
		await again;
		reads()[0].answer(200, body(ODILE));
		await peeked;
		expect(mine.code).toBe(TOVE);
	});

	it('a signed-out page never gets it, for any of the calls that shared it', async () => {
		const calls = [fetchMyPlayer({ api }), fetchMySettings({ api }), fetchMyEmails({ api })];
		const ends = Promise.allSettled(calls);
		await settled();
		expect(reads()).toHaveLength(1);
		session.apply({ status: 'signed_out' });
		reads()[0].answer(200, body(ODILE));
		for (const end of await ends) expect(end.status).toBe('rejected');
	});

	it('a read from before a sign out began is not joined, though the player still looks signed in', async () => {
		void fetchMyPlayer({ api }).catch(() => {});
		await settled();
		session.beginSignOut();
		void fetchMyPlayer({ api }).catch(() => {});
		await settled();
		expect(reads()).toHaveLength(2);
	});

	it('the same player who signs in again gets a new read', async () => {
		void fetchMyPlayer({ api }).catch(() => {});
		await settled();
		session.apply({ status: 'signed_out' });
		signIn('odile@example.com');
		void fetchMyPlayer({ api }).catch(() => {});
		await settled();
		expect(reads()).toHaveLength(2);
	});
});

describe('a change', () => {
	it('a read after a save does not join one from before it, or from while it was out', async () => {
		const before = fetchMyEmails({ api });
		await settled();
		const save = updateMyEmail('recorded_match_emails', false, { api });
		const during = fetchMyEmails({ api });
		await settled();
		expect(reads()).toHaveLength(2);
		sent.find((one) => one.method === 'PATCH')!.answer(200, body(ODILE, false));
		await save;
		const after = fetchMyEmails({ api });
		await settled();
		expect(reads()).toHaveLength(3);
		reads()[2].answer(200, body(ODILE, false));
		expect((await after)?.recorded_match_emails).toBe(false);
		reads()[0].answer(200, body(ODILE));
		reads()[1].answer(200, body(ODILE));
		await Promise.all([before, during]);
	});

	it('nor after a change that got no answer, which may have been saved', async () => {
		const removal = removeMyPicture({ api });
		removal.catch(() => {});
		void fetchMyProfile({ api }).catch(() => {});
		await settled();
		sent.find((one) => one.method === 'DELETE')!.lose();
		await expect(removal).rejects.toMatchObject({ kind: 'network' });
		void fetchMyProfile({ api }).catch(() => {});
		await settled();
		expect(reads()).toHaveLength(2);
	});

	it('load() again asks the backend again while a read is out', async () => {
		const first = mine.load();
		await settled();
		const again = mine.load();
		await settled();
		expect(reads()).toHaveLength(2);
		reads()[1].answer(200, body(ODILE));
		reads()[0].answer(500);
		await Promise.all([first, again]);
		expect(mine.status).toBe('ready');
	});
});

describe('a failed read', () => {
	it.each([
		['network', (one: Sent) => one.lose()],
		['server', (one: Sent) => one.answer(503)]
	] as const)(
		'tells every page that shared it that it was %s, and can be tried again',
		async (kind, end) => {
			const page = owner();
			const emails = new EmailSettingsStore({
				fetchMyEmails: (options) => fetchMyEmails({ api, ...options })
			});
			const all = [mine.load(), page.find(), emails.load()];
			await settled();
			expect(reads()).toHaveLength(1);
			end(reads()[0]);
			await Promise.all(all);
			expect([mine.errorKind, page.errorKind, emails.errorKind]).toEqual([kind, kind, kind]);

			const again = [page.retry(), mine.load(), emails.load()];
			await settled();
			// Each Try again asks for itself.
			expect(reads()).toHaveLength(4);
			for (const read of reads().slice(1)) read.answer(200, body(ODILE));
			await Promise.all(again);
			expect([mine.status, page.status, emails.status]).toEqual(['ready', 'ready', 'ready']);
		}
	);

	it('is not joined by a call made as it fails', async () => {
		const retried = fetchMyPlayer({ api }).catch((error: unknown) => {
			expect(isAppError(error)).toBe(true);
			return fetchMyPlayer({ api });
		});
		await settled();
		reads()[0].answer(500);
		await settled();
		expect(reads()).toHaveLength(2);
		reads()[1].answer(200, body(ODILE));
		expect(await retried).toMatchObject({ code: ODILE });
	});
});
