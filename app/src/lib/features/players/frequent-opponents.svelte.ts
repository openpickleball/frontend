import { api as appApi, isAppError, unwrap } from '#lib/api/index.js';
import type { ApiOption, AppErrorKind } from '#lib/api/index.js';
import { toHeadToHead } from './partner-stats.js';
import { nullOn404 } from './services.js';
import type { FrequentOpponents } from './types.js';

/**
 * The opponents you met most, from `GET me/insights/opponents` (`get_my_frequent_opponents`). It
 * always answers for the signed-in player, whichever page asks, so only your own page may ask.
 * `null` on a 404: the operation never sends one, so the backend doesn't have it yet. Throws an
 * `AppError` for anything else. Not in `services.ts`, which is part of what Home downloads first.
 */
export async function fetchMyOpponents({
	api = appApi
}: ApiOption = {}): Promise<FrequentOpponents | null> {
	return nullOn404(async () => {
		const dto = await unwrap(api.open.GET('/api/v1/me/insights/opponents'));
		return {
			state: dto.state,
			minimum: dto.minimum,
			needed: dto.needed,
			opponents: dto.opponents.map((item) => ({
				...toHeadToHead(item),
				lastMetOn: item.last_met_on
			}))
		};
	});
}

export type FrequentOpponentsStatus = 'idle' | 'loading' | 'ready' | 'hidden' | 'error';

/**
 * The opponents you met most, for your own Insights page (frontend#917). `hidden` is a 404. A newer
 * `load` wins, and an answer for an earlier player, or one that lands after `cancel()`, is dropped.
 */
export class FrequentOpponentsView {
	status = $state<FrequentOpponentsStatus>('idle');
	/** Null unless `status` is `ready`. */
	answer = $state.raw<FrequentOpponents | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: () => Promise<FrequentOpponents | null>;
	#player: string | null = null;

	constructor(fetch: () => Promise<FrequentOpponents | null> = fetchMyOpponents) {
		this.#fetch = fetch;
	}

	/**
	 * Load the opponents of `player`, the signed-in player's own code, or clear them for `null`. The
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
