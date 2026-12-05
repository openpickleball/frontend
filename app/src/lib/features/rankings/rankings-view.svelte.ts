import { isAppError, type OpenComponents } from '#lib/api/index.js';
import {
	fetchRankings,
	type RankingArea,
	type RankingEntry,
	type RankingPage
} from './rankings.js';

type RatingFormat = OpenComponents['schemas']['RatingFormat'];

/**
 * - `idle`: `show()` has not run.
 * - `loading`: asking the backend for the first page.
 * - `ready`: the page is read (it may list nobody).
 * - `throttled`: too many reads (429).
 * - `error`: the backend could not be reached, or refused.
 */
export type RankingsStatus = 'idle' | 'loading' | 'ready' | 'throttled' | 'error';

export type RankingsFetcher = (
	format: RatingFormat,
	area: RankingArea,
	offset: number,
	options: { signal: AbortSignal }
) => Promise<RankingPage>;

/**
 * The ranking on screen: one format and one area, read a page at a time. It keeps the entries in
 * the backend's order, and drops an answer that is no longer the one asked for (a newer pick, or
 * a cancel). It works out nothing.
 */
export class RankingsView {
	status = $state<RankingsStatus>('idle');
	entries = $state<RankingEntry[]>([]);
	hasMore = $state(false);
	areaTooSmall = $state(false);
	asOf = $state<string | null>(null);
	/** A "Show more" is on its way. */
	loadingMore = $state(false);
	/** A "Show more" failed. The entries already shown stay. */
	moreFailed = $state(false);

	#fetch: RankingsFetcher;
	#format: RatingFormat = 'doubles';
	#area: RankingArea = null;
	#run = 0;
	#sent = 0;
	#abort: AbortController | null = null;

	constructor(fetcher: RankingsFetcher = (f, a, o, opts) => fetchRankings(f, a, o, opts)) {
		this.#fetch = fetcher;
	}

	/** Read the first page of the ranking in `format` and `area`. */
	async show(format: RatingFormat, area: RankingArea): Promise<void> {
		this.cancel();
		const run = ++this.#run;
		const abort = new AbortController();
		this.#abort = abort;
		this.#format = format;
		this.#area = area;
		this.status = 'loading';
		this.entries = [];
		this.hasMore = false;
		this.areaTooSmall = false;
		this.loadingMore = false;
		this.moreFailed = false;
		try {
			const page = await this.#fetch(format, area, 0, { signal: abort.signal });
			if (run !== this.#run) return;
			this.entries = page.entries;
			this.#sent = page.received;
			this.hasMore = page.hasMore;
			this.areaTooSmall = page.areaTooSmall;
			this.asOf = page.asOf;
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run) return;
			this.status = isAppError(error) && error.status === 429 ? 'throttled' : 'error';
		}
	}

	/** Read the next page and add it after the entries shown. */
	async more(): Promise<void> {
		if (this.status !== 'ready' || !this.hasMore || this.loadingMore) return;
		const run = this.#run;
		const abort = this.#abort ?? new AbortController();
		this.loadingMore = true;
		this.moreFailed = false;
		try {
			// The offset is the number of entries sent, not shown: a skipped one still counts.
			const page = await this.#fetch(this.#format, this.#area, this.#sent, {
				signal: abort.signal
			});
			if (run !== this.#run) return;
			this.#sent += page.received;
			this.entries = [...this.entries, ...page.entries];
			this.hasMore = page.hasMore;
		} catch {
			if (run === this.#run) this.moreFailed = true;
		} finally {
			if (run === this.#run) this.loadingMore = false;
		}
	}

	/** Drop what is in flight. A late answer changes nothing. */
	cancel(): void {
		this.#run++;
		this.#abort?.abort();
		this.#abort = null;
		this.loadingMore = false;
	}
}
