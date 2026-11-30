import type { Match, MatchCode } from '#lib/domain/index.js';
import { getMatch } from './services.js';

/** Reads one match. `getMatch` by default, without putting it in the cache. */
export type MovedMatchFetch = (code: string) => Promise<Match>;

/** One match behind a rating change: still loading, read, or not read (a failure or a 404). */
export type MovedMatch =
	{ status: 'loading' } | { status: 'ready'; match: Match } | { status: 'failed' };

const LOADING: MovedMatch = { status: 'loading' };

const defaultFetch: MovedMatchFetch = (code) => getMatch(code as MatchCode, { remember: false });

/**
 * The matches behind one page of "What moved it", one read per match. `load(codes)` reads the
 * codes of a page, and a newer `load` or `cancel()` drops whatever an earlier page still waits
 * for, so a late answer never shows on the wrong page.
 */
export class MovedMatches {
	#reads = $state.raw<Record<string, MovedMatch>>({});
	#fetch: MovedMatchFetch;
	#run = 0;

	constructor(fetch: MovedMatchFetch = defaultFetch) {
		this.#fetch = fetch;
	}

	/** The match for `code`, or `loading` while it is not known yet. */
	get(code: string): MovedMatch {
		return this.#reads[code] ?? LOADING;
	}

	/** Read every code once. Resolves when all have settled. Never rejects. */
	async load(codes: readonly string[]): Promise<void> {
		const run = ++this.#run;
		const unique = codes.filter((code, index) => codes.indexOf(code) === index);
		this.#reads = {};
		await Promise.all(
			unique.map(async (code) => {
				let read: MovedMatch;
				try {
					read = { status: 'ready', match: await this.#fetch(code) };
				} catch {
					read = { status: 'failed' };
				}
				if (run === this.#run) this.#reads = { ...this.#reads, [code]: read };
			})
		);
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
