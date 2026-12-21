/**
 * A stand-in for SvelteKit's page state and history, for the Simple record form's component tests
 * (frontend#761). `goto` with `shallow` adds or replaces an entry, `back` goes one entry back as the
 * phone's back button does (`forward` one entry on), and `reload` drops `page.state` as a reload
 * does (no `persistState`).
 */
/* eslint-disable svelte/prefer-svelte-reactivity -- the made-up page replaces its URL, never changes one */
// No app module here: the router mocks import this one, and the app's modules import the router.
import { tick } from 'svelte';

type Entry = { url: URL; state: App.PageState };

export const fakePage = $state<{ url: URL; state: App.PageState }>({
	url: new URL('http://localhost/record'),
	state: {}
});

/** SvelteKit's `navigating`: where a navigation under way is going, or null. */
export const fakeNavigating = $state<{ to: { url: URL } | null }>({ to: null });

/**
 * Shallow gotos as SvelteKit 3.5 does them, for the tests that turn it on (`startAt` turns it off):
 * the page renders once before `page.state` changes, and `page.url` never changes.
 */
export const kit = { strict: false };

let entries: Entry[] = [];
let at = 0;

/** Start a test at an address, `/record` by default, with one history entry. */
export function startAt(path = '/record'): void {
	const url = new URL(path, 'http://localhost');
	entries = [{ url, state: {} }];
	at = 0;
	fakePage.url = url;
	fakePage.state = {};
	fakeNavigating.to = null;
	kit.strict = false;
}

/** Every `goto` the page made, for the tests to read. */
export const gotos: { url: string; opts: Record<string, unknown> }[] = [];

export async function fakeGoto(
	url: string | URL,
	opts: { shallow?: boolean; replace?: boolean; state?: App.PageState } = {}
): Promise<void> {
	gotos.push({ url: String(url), opts });
	const strict = kit.strict && opts.shallow === true;
	const next: Entry = {
		url: strict ? fakePage.url : new URL(String(url), fakePage.url),
		state: opts.state ?? {}
	};
	if (opts.replace) entries[at] = next;
	else {
		entries = entries.slice(0, at + 1);
		entries.push(next);
		at++;
	}
	if (strict) await tick();
	fakePage.url = next.url;
	fakePage.state = next.state;
}

/** The phone's back button. */
export function back(): void {
	if (at === 0) return;
	at--;
	fakePage.url = entries[at].url;
	fakePage.state = entries[at].state;
}

/** The browser's forward button. */
export function forward(): void {
	if (at === entries.length - 1) return;
	at++;
	fakePage.url = entries[at].url;
	fakePage.state = entries[at].state;
}

/** A reload: the address stays, `page.state` is gone. */
export function reload(): void {
	fakePage.state = {};
}

/** How many entries are in the history. */
export function depth(): number {
	return entries.length;
}
