import { isAppError } from '#lib/api/index.js';
import type { AppErrorKind } from '#lib/api/index.js';

export type OwnInsightStatus = 'idle' | 'loading' | 'ready' | 'hidden' | 'error';

/**
 * One read about the signed-in player for a section of their own Insights page (frontend#917,
 * #919). `hidden` is a 404, which `fetch` gives as `null`. A newer `load` wins, and an answer for an
 * earlier player, or one that lands after `cancel()`, is dropped.
 */
export class OwnInsightView<T> {
	status = $state<OwnInsightStatus>('idle');
	/** Null unless `status` is `ready`. */
	answer = $state.raw<T | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: () => Promise<T | null>;
	#player: string | null = null;

	constructor(fetch: () => Promise<T | null>) {
		this.#fetch = fetch;
	}

	/**
	 * Load the answer for `player`, the signed-in player's own code, or clear it for `null`. The
	 * request names no player, so the caller passes a code only on that player's own page. Never
	 * rejects. Resolves `true` when the answer was kept, and `false` when a later `load` or
	 * `cancel()` dropped it.
	 */
	async load(player: string | null): Promise<boolean> {
		const run = ++this.#run;
		this.#player = player;
		this.answer = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		this.status = 'loading';
		try {
			const answer = await this.#fetch();
			if (run !== this.#run) return false;
			this.answer = answer;
			this.status = answer === null ? 'hidden' : 'ready';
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
