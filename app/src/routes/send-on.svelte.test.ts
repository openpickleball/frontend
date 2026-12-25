/** A page that sends the player on waits for any navigation under way (frontend#965). */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Stand-ins for the router: `under.way` is the navigation, and `goto` starts one as the real one does.
const router = vi.hoisted(() => ({
	goto: vi.fn(),
	navigating: { to: null as object | null }
}));
vi.mock('$app/navigation', () => ({ goto: router.goto }));
vi.mock('$app/state', () => ({ navigating: router.navigating }));

const { sendOn } = await import('./send-on.svelte.js');

const elsewhere = { url: new URL('http://localhost/players') };
const under = $state<{ way: object | null }>({ way: null });
let target = $state<string | null>(null);
let leave = () => {};

Object.defineProperty(router.navigating, 'to', { get: () => under.way });

/** A page that calls `sendOn` as it initializes. */
function openPage() {
	leave = $effect.root(() => sendOn(() => target));
	flushSync();
}

const sent = () => router.goto.mock.calls;
const once = (address: string) => [[address, { replaceState: true }]];

beforeEach(() => {
	under.way = null;
	target = null;
	router.goto.mockReset().mockImplementation(async (address: string) => {
		under.way = { url: new URL(address, 'http://localhost') };
	});
});
afterEach(() => leave());

it('does nothing with no target', () => {
	openPage();
	expect(sent()).toEqual([]);
});

it('replaces the address once there is a target, and only once while it goes there', () => {
	openPage();
	target = '/players/P-1/insights';
	flushSync();
	flushSync();
	expect(sent()).toEqual(once('/players/P-1/insights'));
});

it('waits while the player is on their way elsewhere', () => {
	openPage();
	under.way = elsewhere;
	flushSync();
	target = '/players/P-1/insights';
	flushSync();
	expect(sent()).toEqual([]);
	// The page they asked for shows, so this one is gone.
	leave();
	under.way = null;
	flushSync();
	expect(sent()).toEqual([]);
});

it('goes when that navigation ends and the page is still there', () => {
	target = '/players/P-1/insights';
	under.way = elsewhere;
	openPage();
	expect(sent()).toEqual([]);
	under.way = null;
	flushSync();
	expect(sent()).toEqual(once('/players/P-1/insights'));
});

it('stays when the target is gone by the end of that navigation', () => {
	target = '/players/P-1/insights';
	under.way = elsewhere;
	openPage();
	target = null;
	under.way = null;
	flushSync();
	expect(sent()).toEqual([]);
});
