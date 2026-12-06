import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchRatingHistory } from './services.js';
import type { RatingChange, RatingHistoryPage } from './types.js';

/** Fetches `limit` changes from `offset`. `null` when the backend has none to show (a 404). */
export type SeriesFetcher = (
	code: string,
	offset: number,
	limit: number
) => Promise<RatingHistoryPage | null>;

/** The backend's largest page of rating history. */
export const SERIES_PAGE_SIZE = 100;
/** The chart reads at most this many pages, so at most 500 changes. */
export const SERIES_MAX_PAGES = 5;

/**
 * `loading` until every page is in. `hidden` is a 404 on any page: an unknown code or an inactive
 * account, which the backend answers alike (no setting hides the history, backend ADR 0097). A
 * 404 on a later page (the account went inactive while it was read) hides it too, and nothing
 * read is kept.
 * `error` is any other failure, on any page.
 */
export type SeriesStatus = 'idle' | 'loading' | 'ready' | 'hidden' | 'error';

/** What makes two rows the same change: when, which format, what kind, the value, match and delta. */
function sameChangeKey(change: RatingChange): string {
	return JSON.stringify([
		change.recordedAt,
		change.format,
		change.kind,
		change.value,
		change.match,
		change.delta
	]);
}

const defaultFetch: SeriesFetcher = (code, offset, limit) =>
	fetchRatingHistory(code, offset, { limit });

/**
 * A player's whole rating history for the chart, newest first as the backend sends it. `load`
 * reads pages of 100 until it has `count` changes, and stops after 5 pages (`truncated` is then
 * true). A newer `load` wins, and an answer for an earlier code, or one that lands after
 * `cancel()`, is dropped. It fits `ProfileSection`, so the profile can wait for it.
 */
export class RatingHistorySeries {
	status = $state<SeriesStatus>('idle');
	items = $state.raw<RatingChange[]>([]);
	/** How many changes the backend has in all. */
	count = $state(0);
	/** True when the backend has more changes than were read. */
	truncated = $state(false);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: SeriesFetcher;
	#code: string | null = null;

	constructor(fetch: SeriesFetcher = defaultFetch) {
		this.#fetch = fetch;
	}

	/**
	 * Read the history for `code`, or clear it for `null`. Never rejects. Resolves `true` when the
	 * answer was kept, and `false` when a later `load` or `cancel()` dropped it.
	 */
	async load(code: string | null): Promise<boolean> {
		const run = ++this.#run;
		this.#code = code;
		this.items = [];
		this.count = 0;
		this.truncated = false;
		this.errorKind = null;
		if (code === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const items: RatingChange[] = [];
			// A plain record, not reactive state: it lives only for this read.
			const seen: Record<string, true> = {};
			let offset = 0;
			let count = 0;
			for (let pages = 0; pages < SERIES_MAX_PAGES; pages++) {
				const page = await this.#fetch(code, offset, SERIES_PAGE_SIZE);
				if (run !== this.#run) return false;
				if (!page) {
					this.status = 'hidden';
					return true;
				}
				// A change recorded between two reads moves the rest down by one, so a page can
				// repeat the last row of the one before. Drop exact repeats.
				for (const item of page.items) {
					const key = sameChangeKey(item);
					if (seen[key]) continue;
					seen[key] = true;
					items.push(item);
				}
				count = page.count;
				offset += SERIES_PAGE_SIZE;
				// A page the backend sent empty means the history got shorter since the first one:
				// stop there. A page of rows the app does not know is not empty, so read on.
				if (offset >= count || (page.sent ?? page.items.length) === 0) {
					offset = count;
					break;
				}
			}
			this.items = items;
			this.count = count;
			this.truncated = offset < count;
			this.status = 'ready';
			return true;
		} catch (error) {
			if (run !== this.#run) return false;
			// Anything that is not an AppError (such as a response we could not read) is on our side.
			this.errorKind = isAppError(error) ? error.kind : 'server';
			this.status = 'error';
			return true;
		}
	}

	/** Read the history again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.load(this.#code));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
