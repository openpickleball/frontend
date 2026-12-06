import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import type { Match, MatchPage } from '#lib/domain/index.js';
import { listPlayerMatches } from './services.js';

/** Fetches one page of a player's matches. `null` when the backend has none to show (a 404). */
export type PlayerPageFetcher = (code: string, offset: number) => Promise<MatchPage | null>;

/**
 * `loading` before the first page and while it loads again. `hidden` is the 404: an unknown
 * code or an inactive account, which the backend answers alike (no setting hides the matches,
 * backend ADR 0097). `error` is any other failure.
 */
export type FeedStatus = 'idle' | 'loading' | 'ready' | 'hidden' | 'error';

/** Anything that is not an AppError (such as a response we could not read) is on our side. */
function kindOf(error: unknown): AppErrorKind {
	return isAppError(error) ? error.kind : 'server';
}

/**
 * A player's matches on their profile, newest first. `load(code)` reads the first page and
 * `more()` adds the next one below it. A newer `load` wins, and an answer for an earlier code, or
 * one that lands after `cancel()`, is dropped. "Show more" keeps its own state, so a failure
 * there keeps the rows already shown.
 */
export class PlayerMatchFeed {
	status = $state<FeedStatus>('idle');
	items = $state.raw<Match[]>([]);
	count = $state(0);
	/** Why the first page failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);
	/** `loading` while `more()` is out, `error` when it failed. */
	moreStatus = $state<'idle' | 'loading' | 'error'>('idle');
	/** Why the last `more()` failed. Null unless `moreStatus` is `error`. */
	moreErrorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: PlayerPageFetcher;
	#code: string | null = null;
	/** Read from the backend so far, which can differ from `items.length` once a repeat is dropped. */
	#offset = $state(0);

	constructor(fetch: PlayerPageFetcher = (code, offset) => listPlayerMatches(code, offset)) {
		this.#fetch = fetch;
	}

	/** True while the backend has matches the list doesn't show yet. */
	get hasMore(): boolean {
		return this.status === 'ready' && this.#offset < this.count;
	}

	/**
	 * Clear the list and read the first page for `code`. Never rejects. Resolves `true` when the
	 * answer was kept, and `false` when a later `load` or `cancel()` dropped it.
	 */
	async load(code: string): Promise<boolean> {
		const run = ++this.#run;
		this.#code = code;
		this.#offset = 0;
		this.items = [];
		this.count = 0;
		this.errorKind = null;
		this.moreStatus = 'idle';
		this.moreErrorKind = null;
		this.status = 'loading';
		try {
			const page = await this.#fetch(code, 0);
			if (run !== this.#run) return false;
			if (!page) {
				this.status = 'hidden';
				return true;
			}
			this.items = page.items;
			this.count = page.count;
			this.#offset = page.items.length;
			this.status = 'ready';
			return true;
		} catch (error) {
			if (run !== this.#run) return false;
			this.errorKind = kindOf(error);
			this.status = 'error';
			return true;
		}
	}

	/** Read the first page again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.load(this.#code));
	}

	/**
	 * Add the next page below the list. Resolves with the index of the first new row, so the page
	 * can move focus there, or null when nothing was added: it failed, it was dropped, the page
	 * held only matches already shown, or there was nothing more to read.
	 */
	async more(): Promise<number | null> {
		const code = this.#code;
		if (code === null || !this.hasMore || this.moreStatus === 'loading') return null;
		const run = this.#run;
		const offset = this.#offset;
		this.moreStatus = 'loading';
		this.moreErrorKind = null;
		try {
			const page = await this.#fetch(code, offset);
			if (run !== this.#run) return null;
			// A 404 now (the account went inactive since the first page) is a failure of Show more: the
			// rows already shown stay, and the section does not vanish under the player's focus.
			if (!page) {
				this.moreErrorKind = 'not_found';
				this.moreStatus = 'error';
				return null;
			}
			// A match confirmed between two reads moves the rest down by one, so the next page can
			// repeat one already shown.
			const shown = this.items.map((match) => match.code);
			const added = page.items.filter((match) => !shown.includes(match.code));
			const first = this.items.length;
			this.items = [...this.items, ...added];
			this.count = page.count;
			this.#offset = offset + page.items.length;
			// An empty page means the list got shorter: stop offering more.
			if (page.items.length === 0) this.count = this.#offset;
			this.moreStatus = 'idle';
			return added.length > 0 ? first : null;
		} catch (error) {
			if (run !== this.#run) return null;
			this.moreErrorKind = kindOf(error);
			this.moreStatus = 'error';
			return null;
		}
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
