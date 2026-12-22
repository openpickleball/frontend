import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchMySeasonRecap } from './services.js';
import type { SeasonRecap } from './types.js';

export type SeasonRecapStatus = 'idle' | 'loading' | 'ready' | 'error';
type RecapFetcher = (year: number) => Promise<SeasonRecap>;

/**
 * One year of your own matches, for the season recap page (frontend#807). A newer `load` wins, and
 * an answer for another year or account, or one that lands after `cancel()`, is dropped.
 */
export class SeasonRecapView {
	status = $state<SeasonRecapStatus>('idle');
	/** Null unless `status` is `ready`. */
	recap = $state.raw<SeasonRecap | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: RecapFetcher;
	#asked: { player: string; year: number } | null = null;

	constructor(fetch: RecapFetcher = fetchMySeasonRecap) {
		this.#fetch = fetch;
	}

	/**
	 * Load the recap of `year` for `player`, the signed-in player's own code, or clear it for `null`.
	 * The request names no player, so the caller passes a code only on that player's own page. Never
	 * rejects. Resolves `true` when the answer was kept, and `false` when a later `load` or
	 * `cancel()` dropped it.
	 */
	async load(player: string | null, year: number): Promise<boolean> {
		const run = ++this.#run;
		this.#asked = player === null ? null : { player, year };
		this.recap = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const recap = await this.#fetch(year);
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

	/** Load the same year again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#asked !== null && (await this.load(this.#asked.player, this.#asked.year));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}

/**
 * Whether your own Insights has a recap to link to: the first of `years` that is ready. It reads
 * the next year only when the one before is not ready, so two reads at most, and a failure means
 * no link.
 */
export class RecapOffer {
	/** The year to link to. Null while the read is out, after a failure and with none ready. */
	year = $state<number | null>(null);

	#run = 0;
	#fetch: RecapFetcher;

	constructor(fetch: RecapFetcher = fetchMySeasonRecap) {
		this.#fetch = fetch;
	}

	/** Look for `player`, the signed-in player's own code, or clear it for `null`. Never rejects. */
	async load(player: string | null, years: readonly number[]): Promise<void> {
		const run = ++this.#run;
		this.year = null;
		if (player === null) return;
		try {
			for (const year of years) {
				const { state } = await this.#fetch(year);
				if (run !== this.#run) return;
				if (state === 'ready') {
					this.year = year;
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
