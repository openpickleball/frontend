/**
 * The bell's two lists when the app comes back to the front (frontend#1057). The real stores and the
 * real session read run, and only the two list calls and `fetch` are stand-ins. Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { invalidateAll } from '$app/navigation';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import {
	confirmMatch,
	matchCache,
	needsYou,
	type listMyMatches
} from '#lib/features/matches/index.js';
// eslint-disable-next-line boundaries/dependencies -- the made-up match the feature's own tests use
import { viewerMatch } from '#lib/features/matches/testing.js';
import {
	devicePush,
	notifications,
	type AppNotification,
	type listNotifications
} from '#lib/features/notifications/index.js';
import { myCode } from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';
import NotificationsRoute from './notifications/+page.svelte';

const { matchReads, noticeReads } = vi.hoisted(() => ({
	matchReads: vi.fn<typeof listMyMatches>(),
	noticeReads: vi.fn<typeof listNotifications>()
}));
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(async () => {}),
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: noticeReads
}));
vi.mock('#lib/features/matches/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listMyMatches: matchReads
}));

const QUILL = 'quill@example.com';
const WREN = 'wren@example.com';
const CODE = buildCode('player', '9HJD3XK') as PlayerCode;
const OLD = viewerMatch({}, { code: buildCode('match', '00000000001') as MatchCode });
const NEW = viewerMatch({}, { code: buildCode('match', '00000000002') as MatchCode });
const notice = (handle: string): AppNotification => ({
	handle,
	kind: 'match_disputed',
	match: OLD.code,
	createdAt: '2026-12-04T10:00:00Z',
	readAt: null
});

let mounts = 0;
const children = createRawSnippet(() => ({
	render: () => '<p>page</p>',
	setup: () => void mounts++
}));
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));
const bell = () => document.querySelector('[data-testid="notifications-bell"]')?.ariaLabel;

const giveMatches = (items: Match[]) =>
	matchReads.mockImplementation(async (_states, _offset, options) => {
		options?.cache?.rememberAll(items);
		return { items, count: items.length };
	});
const giveNotices = (items: AppNotification[]) =>
	noticeReads.mockImplementation(async () => ({
		items,
		count: items.length,
		unreadCount: items.length
	}));

/** How many seconds later than the real time it is, for the age of a read. */
let later: number;
let visible: DocumentVisibilityState;
/** What the session read answers. */
let whoIsIn: () => Promise<Response>;
let sessionReads: number;

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const signedInAs = (email: string) =>
	json(200, {
		status: 200,
		data: { user: { email, display: email, has_usable_password: true }, methods: [] },
		meta: { is_authenticated: true }
	});

function comeBack(state: DocumentVisibilityState = 'visible') {
	visible = state;
	document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
}

async function open() {
	const layout = await render(RootLayout, { children, params: {}, data: {} } as never);
	await vi.waitFor(() => expect(needsYou.status).toBe('ready'));
	await vi.waitFor(() => expect(notifications.status).toBe('ready'));
	expect([matchReads.mock.calls.length, noticeReads.mock.calls.length]).toEqual([1, 1]);
	return layout;
}
const reads = () => [matchReads.mock.calls.length, noticeReads.mock.calls.length];

beforeEach(() => {
	later = 0;
	visible = 'visible';
	sessionReads = 0;
	whoIsIn = async () => signedInAs(QUILL);
	const now = Date.now.bind(Date);
	vi.spyOn(Date, 'now').mockImplementation(() => now() + later * 1000);
	vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visible);
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			if (!new Request(input, init).url.endsWith('/auth/session')) return json(200, {});
			sessionReads++;
			return whoIsIn();
		})
	);
	vi.spyOn(devicePush, 'check').mockResolvedValue();
	vi.spyOn(devicePush, 'forget').mockResolvedValue();
	vi.spyOn(myCode, 'peek').mockResolvedValue();
	giveMatches([OLD]);
	giveNotices([notice('a')]);
	session.apply({ status: 'signed_in', email: QUILL });
	myCode.status = 'ready';
	myCode.code = CODE;
});
afterEach(async () => {
	toast.dismiss();
	await cleanup();
	needsYou.reset();
	notifications.reset();
	matchCache.reset();
	myCode.reset();
	session.reset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.mocked(invalidateAll).mockClear();
	matchReads.mockReset();
	noticeReads.mockReset();
});

it('reads each list once more, and the bell shows what came in', async () => {
	await open();
	expect(bell()).toContain('1 needs you');
	giveMatches([OLD, NEW]);
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(bell()).toContain('2 need you'));
	await vi.waitFor(() => expect(reads()).toEqual([2, 2]));
	// Each list is new again, so another look away changes nothing.
	comeBack('hidden');
	comeBack();
	await pause();
	expect(reads()).toEqual([2, 2]);
});

it('reads nothing within the minute', async () => {
	await open();
	later = 50;
	comeBack();
	await pause();
	expect(reads()).toEqual([1, 1]);
	expect(sessionReads).toBe(0);
});

it('reads nothing while the page is hidden', async () => {
	await open();
	later = 61;
	comeBack('hidden');
	await pause();
	expect(reads()).toEqual([1, 1]);
	expect(sessionReads).toBe(0);
});

it('reads nothing when signed out', async () => {
	await open();
	session.apply({ status: 'signed_out' });
	later = 61;
	comeBack();
	await pause();
	expect(reads()).toEqual([1, 1]);
	expect(sessionReads).toBe(0);
});

it.each([
	['a sign out is under way', () => session.beginSignOut()],
	['a sign out is not confirmed', () => void (session.signOutUnconfirmed = true)],
	['the account is being deleted', () => void (session.deleting = true)]
])('reads nothing while %s', async (_, leave) => {
	await open();
	leave();
	later = 61;
	comeBack();
	await pause();
	expect(reads()).toEqual([1, 1]);
	expect(sessionReads).toBe(0);
});

it('reads nothing when a sign out begins while it asks who is signed in', async () => {
	await open();
	let answer: (response: Response) => void = () => {};
	whoIsIn = () => new Promise((resolve) => (answer = resolve));
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(sessionReads).toBe(1));
	session.beginSignOut();
	answer(signedInAs(QUILL));
	await pause();
	expect(reads()).toEqual([1, 1]);
});

it("never shows another account's lists as this one's, when another tab changed the account", async () => {
	await open();
	whoIsIn = async () => signedInAs(WREN);
	giveMatches([NEW]);
	giveNotices([notice('b')]);
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(session.email).toBe(WREN));
	// The lists before are gone, and the new account gets its own notifications. Its Needs you waits
	// for its player's code, as on a sign in.
	await vi.waitFor(() => expect(notifications.items.map(({ handle }) => handle)).toEqual(['b']));
	expect(needsYou.count).toBe(0);
	expect(myCode.code).toBeNull();
	expect(reads()).toEqual([1, 2]);
});

it('mounts the page again for another account, so nothing typed for the last one is sent as it', async () => {
	const layout = await open();
	const before = mounts;
	whoIsIn = async () => signedInAs(WREN);
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(mounts).toBe(before + 1));
	await expect.element(layout.getByText(`You're now signed in as ${WREN}`)).toBeInTheDocument();
	await expect
		.element(layout.getByText('The account was changed in another tab.', { exact: true }))
		.toBeInTheDocument();
	expect(invalidateAll).toHaveBeenCalled();
});

it('mounts it again once when a change finds the other account at the same time', async () => {
	await open();
	const before = mounts;
	const answers: ((response: Response) => void)[] = [];
	whoIsIn = () => new Promise((resolve) => answers.push(resolve));
	later = 61;
	comeBack();
	const change = confirmMatch(OLD.code).catch((error: unknown) => error);
	await vi.waitFor(() => expect(answers).toHaveLength(2));
	// The change hears it first.
	answers[1](signedInAs(WREN));
	expect(await change).toMatchObject({ code: 'account_changed' });
	answers[0](signedInAs(WREN));
	await pause();
	expect(session.email).toBe(WREN);
	expect(mounts).toBe(before + 1);
});

it('drops an answer that lands after the account changed', async () => {
	await open();
	let answer = () => {};
	matchReads.mockImplementation(
		(_states, _offset, options) =>
			new Promise((resolve) => {
				answer = () => {
					options?.cache?.rememberAll([NEW]);
					resolve({ items: [NEW], count: 1 });
				};
			})
	);
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(reads()).toEqual([2, 2]));
	session.apply({ status: 'signed_in', email: WREN });
	await pause();
	answer();
	await pause();
	expect(needsYou.count).toBe(0);
	expect(matchCache.get(NEW.code)).toBeUndefined();
});

it('keeps both lists when it cannot ask who is signed in, and tries again at the next return', async () => {
	await open();
	whoIsIn = async () => {
		throw new TypeError('offline');
	};
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(sessionReads).toBe(1));
	await pause();
	expect(reads()).toEqual([1, 1]);
	expect(bell()).toContain('1 needs you, unread');
	whoIsIn = async () => signedInAs(QUILL);
	comeBack();
	await vi.waitFor(() => expect(reads()).toEqual([2, 2]));
});

it('keeps the old lists on the screen while it reads, and when the reads fail', async () => {
	await open();
	const fail: ((error: Error) => void)[] = [];
	const held = () => new Promise<never>((_, reject) => fail.push(reject));
	matchReads.mockImplementation(held);
	noticeReads.mockImplementation(held);
	later = 61;
	comeBack();
	await vi.waitFor(() => expect(fail).toHaveLength(2));
	expect(bell()).toContain('1 needs you, unread');
	expect([needsYou.status, notifications.status]).toEqual(['ready', 'ready']);
	for (const reject of fail) reject(new Error('down'));
	await pause();
	expect(bell()).toContain('1 needs you, unread');
	expect([needsYou.status, notifications.status]).toEqual(['ready', 'ready']);
});

it('reads Needs you again when Notifications opens, however new the list is', async () => {
	await open();
	giveMatches([OLD, NEW]);
	const page = await render(NotificationsRoute, {} as never);
	await expect
		.element(page.getByTestId('needs-you-row'))
		.toHaveTextContent('2 matches need your attention');
	expect(reads()).toEqual([2, 2]);
});
