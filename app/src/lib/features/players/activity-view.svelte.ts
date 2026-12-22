import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchMyActivity } from './services.js';
import type { Activity } from './types.js';

export type ActivityStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The days you played, for "When you play" on your own Insights page (frontend#790). A newer
 * `load` wins, and an answer for an earlier player, or one that lands after `cancel()`, is dropped.
 */
export class ActivityView {
	status = $state<ActivityStatus>('idle');
	/** Null unless `status` is `ready`. */
	activity = $state.raw<Activity | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: () => Promise<Activity>;
	#player: string | null = null;

	constructor(fetch: () => Promise<Activity> = fetchMyActivity) {
		this.#fetch = fetch;
	}

	/**
	 * Load the days of `player`, the signed-in player's own code, or clear them for `null`. The
	 * request names no player, so the caller passes a code only on that player's own page. Never
	 * rejects. Resolves `true` when the answer was kept, and `false` when a later `load` or
	 * `cancel()` dropped it.
	 */
	async load(player: string | null): Promise<boolean> {
		const run = ++this.#run;
		this.#player = player;
		this.activity = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const activity = await this.#fetch();
			if (run !== this.#run) return false;
			this.activity = activity;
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

	/** Load again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#player !== null && (await this.load(this.#player));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
