/** Back or Forward pressed before SvelteKit listens (frontend#960): kept, then replayed once. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Entry = { state: unknown; url: string };

/** A window with only what early-back.ts uses. `goTo` is the browser's Back or Forward. */
function fakeWindow(start: Entry) {
	const target = new EventTarget();
	const replaceState = vi.fn((state: unknown, _title: string, url: string) => {
		win.history.state = state;
		win.location.href = url;
	});
	const win = Object.assign(target, {
		history: { state: start.state, replaceState },
		location: { href: start.url }
	});
	const goTo = ({ state, url }: Entry) => {
		win.history.state = state;
		win.location.href = url;
		target.dispatchEvent(Object.assign(new Event('popstate'), { state }));
	};
	return { win, goTo, replaceState };
}

const PLAYERS = { state: { 'sveltekit:history': { historyIndex: 1 } }, url: 'https://a.test/one' };
const PLAYER = { state: { 'sveltekit:history': { historyIndex: 2 } }, url: 'https://a.test/two' };
const LATER = { state: { 'sveltekit:history': { historyIndex: 3 } }, url: 'https://a.test/three' };

class FakePopStateEvent extends Event {
	state: unknown;
	constructor(type: string, init: { state: unknown }) {
		super(type);
		this.state = init.state;
	}
}

async function start(entry: Entry) {
	const fake = fakeWindow(entry);
	vi.stubGlobal('window', fake.win);
	vi.stubGlobal('history', fake.win.history);
	vi.stubGlobal('location', fake.win.location);
	vi.stubGlobal('PopStateEvent', FakePopStateEvent);
	vi.resetModules();
	const { watchEarlyBack, replayEarlyBack } = await import('./early-back');
	watchEarlyBack();
	/** What SvelteKit's own listener, added after the first navigation, hears. */
	const heard: unknown[] = [];
	const routerListens = () =>
		fake.win.addEventListener('popstate', (event) => heard.push((event as PopStateEvent).state));
	return { ...fake, replayEarlyBack, heard, routerListens };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('Back or Forward before the router listens', () => {
	it('puts the entry back and tells the router, once it listens', async () => {
		const app = await start(PLAYER);
		app.goTo(PLAYERS);
		// The first navigation ends on the page it started on.
		app.win.history.state = PLAYER.state;
		app.win.location.href = PLAYER.url;

		app.replayEarlyBack('enter');
		expect(app.replaceState).not.toHaveBeenCalled();
		app.routerListens();
		vi.runAllTimers();

		expect(app.replaceState).toHaveBeenCalledExactlyOnceWith(PLAYERS.state, '', PLAYERS.url);
		expect(app.heard).toEqual([PLAYERS.state]);
	});

	it('replays only the last of several', async () => {
		const app = await start(LATER);
		app.goTo(PLAYER);
		app.goTo(PLAYERS);
		app.replayEarlyBack('enter');
		app.routerListens();
		vi.runAllTimers();
		expect(app.heard).toEqual([PLAYERS.state]);
		expect(app.win.location.href).toBe(PLAYERS.url);
	});

	it('replays nothing when the player came back to the entry they started on', async () => {
		const app = await start(PLAYER);
		app.goTo(PLAYERS);
		app.goTo({ ...PLAYER, state: structuredClone(PLAYER.state) });
		app.replayEarlyBack('enter');
		app.routerListens();
		vi.runAllTimers();
		expect(app.replaceState).not.toHaveBeenCalled();
		expect(app.heard).toEqual([]);
	});

	it('changes nothing when nothing was pressed', async () => {
		const app = await start(PLAYER);
		app.replayEarlyBack('enter');
		app.routerListens();
		vi.runAllTimers();
		expect(app.replaceState).not.toHaveBeenCalled();
		expect(app.heard).toEqual([]);
	});

	it('leaves an address with no state, such as a hash link, to the browser', async () => {
		const app = await start(PLAYER);
		app.goTo({ state: null, url: `${PLAYER.url}#main` });
		app.replayEarlyBack('enter');
		app.routerListens();
		vi.runAllTimers();
		expect(app.replaceState).not.toHaveBeenCalled();
	});

	it('drops the press when the app already went to another page', async () => {
		const app = await start(PLAYER);
		app.goTo(PLAYERS);
		app.replayEarlyBack('goto');
		app.routerListens();
		vi.runAllTimers();
		expect(app.replaceState).not.toHaveBeenCalled();
		expect(app.heard).toEqual([]);
	});

	it('leaves every later press to the router', async () => {
		const app = await start(PLAYER);
		app.replayEarlyBack('enter');
		app.routerListens();
		vi.runAllTimers();
		app.goTo(PLAYERS);
		app.replayEarlyBack('popstate');
		vi.runAllTimers();
		expect(app.replaceState).not.toHaveBeenCalled();
		expect(app.heard).toEqual([PLAYERS.state]);
	});
});
