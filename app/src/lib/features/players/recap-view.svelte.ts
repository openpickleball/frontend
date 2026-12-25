import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { splitMonth } from './month-recap.js';
import { fetchMyEventRecap, fetchMyMonthRecap } from './recap-services.js';
import type { EventRecap, MonthRecap, ShownState } from './types.js';

/** `missing` is the answer that there is no recap, which only an event gives. */
export type RecapStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

/**
 * One recap of your own matches, for its page (frontend#807, frontend#915). `Key` says which: the
 * year of a season recap, the month (`2026-09`) or the event's code. A newer `load` wins, and an answer for another key or account, or one that
 * lands after `cancel()`, is dropped.
 */
export class RecapView<Key, Recap> {
	status = $state<RecapStatus>('idle');
	/** Null unless `status` is `ready`. */
	recap = $state.raw<Recap | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: (key: Key) => Promise<Recap | null>;
	#asked: { player: string; key: Key } | null = null;

	constructor(fetch: (key: Key) => Promise<Recap | null>) {
		this.#fetch = fetch;
	}

	/**
	 * Load the recap of `key` for `player`, the signed-in player's own code, or clear it for `null`.
	 * The request names no player, so the caller passes a code only on that player's own page. Never
	 * rejects. Resolves `true` when the answer was kept, and `false` when a later `load` or
	 * `cancel()` dropped it.
	 */
	async load(player: string | null, key: Key): Promise<boolean> {
		const run = ++this.#run;
		this.#asked = player === null ? null : { player, key };
		this.recap = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const recap = await this.#fetch(key);
			if (run !== this.#run) return false;
			this.recap = recap;
			this.status = recap === null ? 'missing' : 'ready';
			return true;
		} catch (error) {
			if (run !== this.#run) return false;
			// Anything that is not an AppError (such as a response we could not read) is on our side.
			this.errorKind = isAppError(error) ? error.kind : 'server';
			this.status = 'error';
			return true;
		}
	}

	/** Load the same recap again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#asked !== null && (await this.load(this.#asked.player, this.#asked.key));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}

/**
 * Whether a page has a recap to link to: the first of some keys whose recap is ready. It reads the
 * next one only when the one before is not ready, and a failure means no link.
 */
export class FirstReady<Key> {
	/** What to link to. Null while the read is out, after a failure and with none ready. */
	found = $state.raw<Key | null>(null);

	#run = 0;
	#fetch: (key: Key) => Promise<{ state: ShownState } | null>;

	constructor(fetch: (key: Key) => Promise<{ state: ShownState } | null>) {
		this.#fetch = fetch;
	}

	/** Look for `player`, the signed-in player's own code, or clear it for `null`. Never rejects. */
	async load(player: string | null, keys: readonly Key[]): Promise<void> {
		const run = ++this.#run;
		this.found = null;
		if (player === null) return;
		try {
			for (const key of keys) {
				const recap = await this.#fetch(key);
				if (run !== this.#run) return;
				if (recap?.state === 'ready') {
					this.found = key;
					return;
				}
			}
		} catch {
			// The link is an extra. The page itself says why a recap didn't load.
		}
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}

type MonthFetcher = (year: number, month: number) => Promise<MonthRecap>;
const byMonth = (fetch: MonthFetcher) => (key: string) => {
	const { year, month } = splitMonth(key);
	return fetch(year, month);
};

/** One month of your own matches, by its address form such as `2026-09` (frontend#915). */
export class MonthRecapView extends RecapView<string, MonthRecap> {
	constructor(fetch: MonthFetcher = fetchMyMonthRecap) {
		super(byMonth(fetch));
	}
}

/** The month recap your own Insights links to: this month's, or else last month's. */
export class MonthRecapOffer extends FirstReady<string> {
	constructor(fetch: MonthFetcher = fetchMyMonthRecap) {
		super(byMonth(fetch));
	}
}

/** Your own matches of one event, by its OPEN Code (frontend#915). */
export class EventRecapView extends RecapView<string, EventRecap> {
	constructor(fetch: (code: string) => Promise<EventRecap | null> = fetchMyEventRecap) {
		super(fetch);
	}
}

/** Whether a match page has its event's recap to link to. */
export class EventRecapOffer extends FirstReady<string> {
	constructor(fetch: (code: string) => Promise<EventRecap | null> = fetchMyEventRecap) {
		super(fetch);
	}
}
