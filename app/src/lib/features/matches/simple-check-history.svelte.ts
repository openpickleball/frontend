/**
 * A stand-in for SvelteKit's page state and history, for the Simple score check's component tests.
 * `goto` with `shallow` adds or replaces an entry, `back` goes one entry back as the phone's back
 * button does, and `reload` drops `page.state` as a reload does (no `persistState`). The setup
 * for those tests is in `simple-check-testing.ts`.
 */
/* eslint-disable svelte/prefer-svelte-reactivity -- the made-up page replaces its URL, never changes one */
// Only types here: the router mocks import this module, so it must not import the app's own
// modules, which import the router.
import type { MatchCode } from '#lib/domain/index.js';

type Entry = { url: URL; state: App.PageState };

export const fakePage = $state<{ url: URL; state: App.PageState }>({
	url: new URL('http://localhost/'),
	state: {}
});

let entries: Entry[] = [];
let at = 0;

/** Start a test at a match's page, with one history entry. */
export function startAt(code: MatchCode): void {
	const url = new URL(`http://localhost/matches/${code}`);
	entries = [{ url, state: {} }];
	at = 0;
	fakePage.url = url;
	fakePage.state = {};
}

/** Every `goto` the page made, for the tests to read. */
export const gotos: { url: string; opts: Record<string, unknown> }[] = [];

export async function fakeGoto(
	url: string | URL,
	opts: { shallow?: boolean; replace?: boolean; state?: App.PageState } = {}
): Promise<void> {
	gotos.push({ url: String(url), opts });
	const next: Entry = { url: new URL(String(url), fakePage.url), state: opts.state ?? {} };
	if (opts.replace) entries[at] = next;
	else {
		entries = entries.slice(0, at + 1);
		entries.push(next);
		at++;
	}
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

/** A reload: the address stays, `page.state` is gone. */
export function reload(): void {
	fakePage.state = {};
}

/** How many entries are in the history. */
export function depth(): number {
	return entries.length;
}
