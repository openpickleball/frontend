import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchPlayerStats } from './services.js';
import type { PlayerStats } from './types.js';

/** `fetchPlayerStats` by default. `null` when the backend has none to show (a 404). */
export type StatsFetcher = (code: string) => Promise<PlayerStats | null>;

/**
 * `hidden` is the 404: an unknown code, an inactive account or stats the player keeps private,
 * which the backend answers alike. The app never decides that itself. `error` is any other
 * failure.
 */
export type StatsStatus = 'idle' | 'loading' | 'ready' | 'hidden' | 'error';

/**
 * A player's stats per format, for Home's record, the Ratings tab and a player's profile. A newer
 * `load` wins, and an answer for an earlier code, or one that lands after `cancel()`, is dropped.
 * It fits `ProfileSection`, so the profile can wait for it.
 */
export class PlayerStatsView {
	status = $state<StatsStatus>('idle');
	/** Null unless `status` is `ready`. */
	stats = $state.raw<PlayerStats | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: StatsFetcher;
	#code: string | null = null;

	constructor(fetch: StatsFetcher = fetchPlayerStats) {
		this.#fetch = fetch;
	}

	/**
	 * Load the stats for `code`, or clear them for `null`. Never rejects. Resolves `true` when the
	 * answer was kept, and `false` when a later `load` or `cancel()` dropped it.
	 */
	async load(code: string | null): Promise<boolean> {
		const run = ++this.#run;
		this.#code = code;
		this.stats = null;
		this.errorKind = null;
		if (code === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const found = await this.#fetch(code);
			if (run !== this.#run) return false;
			this.stats = found;
			this.status = found ? 'ready' : 'hidden';
			return true;
		} catch (error) {
			if (run !== this.#run) return false;
			// Anything that is not an AppError (such as a response we could not read) is on our side.
			this.errorKind = isAppError(error) ? error.kind : 'server';
			this.status = 'error';
			return true;
		}
	}

	/** Load the same code again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.load(this.#code));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
