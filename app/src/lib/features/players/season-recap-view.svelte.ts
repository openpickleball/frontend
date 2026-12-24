import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchMySeasonRecap } from './services.js';
import type { SeasonRecap } from './types.js';

export type RecapStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * One recap of your own matches, for its page (frontend#807, frontend#915). `Key` says which: the
 * year of a season recap. A newer `load` wins, and an answer for another key or account, or one that
 * lands after `cancel()`, is dropped.
 */
export class RecapView<Key, Recap> {
	status = $state<RecapStatus>('idle');
	/** Null unless `status` is `ready`. */
	recap = $state.raw<Recap | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: (key: Key) => Promise<Recap>;
	#asked: { player: string; key: Key } | null = null;

	constructor(fetch: (key: Key) => Promise<Recap>) {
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

	/** Load the same recap again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#asked !== null && (await this.load(this.#asked.player, this.#asked.key));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}

/** One year of your own matches. */
export class SeasonRecapView extends RecapView<number, SeasonRecap> {
	constructor(fetch: (year: number) => Promise<SeasonRecap> = fetchMySeasonRecap) {
		super(fetch);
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
	#fetch: (key: Key) => Promise<{ state: string }>;

	constructor(fetch: (key: Key) => Promise<{ state: string }>) {
		this.#fetch = fetch;
	}

	/** Look for `player`, the signed-in player's own code, or clear it for `null`. Never rejects. */
	async load(player: string | null, keys: readonly Key[]): Promise<void> {
		const run = ++this.#run;
		this.found = null;
		if (player === null) return;
		try {
			for (const key of keys) {
				const { state } = await this.#fetch(key);
				if (run !== this.#run) return;
				if (state === 'ready') {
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

/** The season recap your own Insights links to: this year's, or else last year's. */
export class RecapOffer extends FirstReady<number> {
	constructor(fetch: (year: number) => Promise<SeasonRecap> = fetchMySeasonRecap) {
		super(fetch);
	}

	/** The year to link to. */
	get year(): number | null {
		return this.found;
	}
}
