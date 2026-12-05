import type { RankingEntry, RankingPage } from './rankings.js';

// Made-up players for the tests, never real ones.
const FIRST = ['Wren', 'Juniper', 'Calder', 'Odalys', 'Thorne', 'Marisol', 'Beck', 'Ines'];
const LAST = ['Hollis', 'Ashgrove', 'Merrow', 'Penhallow', 'Quist', 'Ravel', 'Starling', 'Tolley'];

/** A made-up row with rank `n`, a code of its own and a rating that falls with the rank. */
export function rankingEntry(n: number, more: Partial<RankingEntry> = {}): RankingEntry {
	return {
		rank: n,
		code: `P-${String(n).padStart(4, '0')}-TST${String(n % 10)}`,
		displayName: `${FIRST[n % FIRST.length]} ${LAST[(n * 3) % LAST.length]}`,
		rating: Math.round((5 - n * 0.02) * 100) / 100,
		reliability: 60 + (n % 30),
		importedReliability: null,
		provisional: false,
		...more
	};
}

/** A page with these rows, dated 2 Dec 2026, with no more to read unless `hasMore` says so. */
export function rankingPage(entries: RankingEntry[], more: Partial<RankingPage> = {}): RankingPage {
	return { entries, hasMore: false, asOf: '2026-12-02', areaTooSmall: false, ...more };
}

export function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}
