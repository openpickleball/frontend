import { toAppError, type AppError, type AppErrorKind } from '#lib/api/index.js';
import {
	EVERYWHERE,
	type RankingArea,
	type RankingEntry,
	type RankingFormat,
	type RankingPage
} from './rankings.js';
import { listRankings } from './services.js';

/** A ranking as the player left it: its pick and every row loaded so far. */
export type KeptRanking = {
	format: RankingFormat;
	area: RankingArea;
	entries: RankingEntry[];
	areaTooSmall: boolean;
	demonstration: boolean;
	hasMore: boolean;
};

/** Fetches one page of a ranking, `offset` entries in. */
export type RankingFetcher = (
	format: RankingFormat,
	area: RankingArea,
	offset: number
) => Promise<RankingPage>;

/** `loading` before the first page and while it loads again. `error` is any failure. */
export type RankingStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * One ranking: a format, everywhere or in an area, best first, as the backend sends it. `load` reads the first
 * page and `more()` appends the next one, at the number of entries read so far. The app sorts,
 * ranks, filters and dedupes nothing: a player repeated across two pages (the list shifted
 * between reads) shows twice. A newer `load` wins, and an answer for an earlier format or area, or
 * one that lands after `cancel()`, is dropped. Show more keeps its own state, so a failure
 * there keeps the rows already shown.
 */
export class RankingFeed {
	status = $state<RankingStatus>('idle');
	entries = $state.raw<RankingEntry[]>([]);
	/** The pick the list is for. */
	format = $state<RankingFormat>('doubles');
	area = $state.raw<RankingArea>(EVERYWHERE);
	/** The area has too few players to rank, so the backend listed none. */
	areaTooSmall = $state(false);
	/** The backend says the figures shown are demonstration ones. */
	demonstration = $state(false);
	/** Why the first page failed. Null unless `status` is `error`. */
	error = $state.raw<AppError | null>(null);
	/** `loading` while `more()` is out, `error` when it failed. */
	moreStatus = $state<'idle' | 'loading' | 'error'>('idle');
	/** Why the last `more()` failed. Null unless `moreStatus` is `error`. */
	moreError = $state.raw<AppError | null>(null);
	/** `refresh()` is out, so the rows are the ones from before it. */
	refreshing = $state(false);

	#run = 0;
	#fetch: RankingFetcher;
	#more = $state(false);

	constructor(fetch: RankingFetcher = listRankings) {
		this.#fetch = fetch;
	}

	get errorKind(): AppErrorKind | null {
		return this.error?.kind ?? null;
	}

	get moreErrorKind(): AppErrorKind | null {
		return this.moreError?.kind ?? null;
	}

	/** True while the backend says more entries follow (`has_more`). */
	get hasMore(): boolean {
		return this.status === 'ready' && this.#more;
	}

	/**
	 * Clear the list and read the first page. Never rejects. Resolves `true` when the answer was
	 * kept, and `false` when a later `load` or `cancel()` dropped it.
	 */
	async load(format: RankingFormat, area: RankingArea = EVERYWHERE): Promise<boolean> {
		this.format = format;
		this.area = area;
		this.areaTooSmall = false;
		this.demonstration = false;
		this.entries = [];
		this.#more = false;
		this.status = 'loading';
		return this.#first();
	}

	/**
	 * Read the first page again, such as after a change, with the rows as they are until it is here.
	 * Meanwhile there is nothing to keep and `more()` does nothing. With no rows yet it is a `load`.
	 * Resolves as `load` does.
	 */
	refresh(): Promise<boolean> {
		return this.status === 'ready' ? this.#first(true) : this.retry();
	}

	/** The first page of the pick, in place of whatever is out. */
	async #first(refreshing = false): Promise<boolean> {
		const run = this.#begin();
		this.refreshing = refreshing;
		try {
			const page = await this.#fetch(this.format, this.area, 0);
			if (run !== this.#run) return false;
			this.refreshing = false;
			this.entries = page.entries;
			this.areaTooSmall = page.areaTooSmall;
			this.demonstration = page.demonstration;
			this.#more = page.hasMore;
			this.status = 'ready';
			return true;
		} catch (error) {
			if (run !== this.#run) return false;
			this.refreshing = false;
			this.entries = [];
			this.error = toAppError(error);
			this.status = 'error';
			return true;
		}
	}

	/** A new run, which drops every answer still in flight. */
	#begin(): number {
		this.error = null;
		this.moreStatus = 'idle';
		this.moreError = null;
		this.refreshing = false;
		return ++this.#run;
	}

	/** The list as it is now, to keep for Back. Null unless it has loaded, and while it loads again. */
	get kept(): KeptRanking | null {
		if (this.status !== 'ready' || this.refreshing) return null;
		return {
			format: this.format,
			area: this.area,
			entries: this.entries,
			areaTooSmall: this.areaTooSmall,
			demonstration: this.demonstration,
			hasMore: this.#more
		};
	}

	/** Show a kept list again, with no read. Drops any answer still in flight. */
	restore(ranking: KeptRanking): void {
		this.#begin();
		this.format = ranking.format;
		this.area = ranking.area;
		this.entries = ranking.entries;
		this.areaTooSmall = ranking.areaTooSmall;
		this.demonstration = ranking.demonstration;
		this.#more = ranking.hasMore;
		this.status = 'ready';
	}

	/** Read the first page again with the same pick. Resolves as `load` does. */
	retry(): Promise<boolean> {
		return this.load(this.format, this.area);
	}

	/**
	 * Append the next page. Resolves with the index of the first new row, so the page can move
	 * focus there; `'dropped'` when a later `load` or `cancel()` dropped the answer, so the page
	 * moves no focus for a pick it no longer shows; or null when nothing was added: it failed, the
	 * page was empty, or there was nothing more to read.
	 */
	async more(): Promise<number | 'dropped' | null> {
		if (!this.hasMore || this.refreshing || this.moreStatus === 'loading') return null;
		const run = this.#run;
		const first = this.entries.length;
		this.moreStatus = 'loading';
		this.moreError = null;
		try {
			const page = await this.#fetch(this.format, this.area, first);
			if (run !== this.#run) return 'dropped';
			this.entries = [...this.entries, ...page.entries];
			this.demonstration = this.demonstration || page.demonstration;
			// An empty page means the list got shorter: stop offering more.
			this.#more = page.hasMore && page.entries.length > 0;
			this.moreStatus = 'idle';
			return page.entries.length > 0 ? first : null;
		} catch (error) {
			if (run !== this.#run) return 'dropped';
			this.moreError = toAppError(error);
			this.moreStatus = 'error';
			return null;
		}
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
