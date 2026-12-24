import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { fetchMyInsights } from './fetch-my-insights.js';
import type { InsightsSummary } from './types.js';

export type InsightsSummaryStatus = 'idle' | 'loading' | 'ready' | 'error';

/** One format's read: still out, or answered. A failed one is not kept. */
type Read = { answer: Promise<InsightsSummary>; summary: InsightsSummary | null };

/**
 * Your own insights in the picked format, for "How you play" on your own Insights page
 * (frontend#788). Each format is read once for as long as it is loaded for the same player. A newer
 * `load` wins: an answer for another player, or one that lands after `cancel()`, is dropped, and
 * one for a format no longer picked waits until that format is picked again.
 */
export class InsightsSummaryView {
	status = $state<InsightsSummaryStatus>('idle');
	/** Null unless `status` is `ready`. */
	summary = $state.raw<InsightsSummary | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: (format: MatchFormat) => Promise<InsightsSummary>;
	#player: string | null = null;
	#format: MatchFormat = 'doubles';
	/** The reads of `#player`. A new player gets a new object, so a late answer changes nothing. */
	#reads: Partial<Record<MatchFormat, Read>> = {};

	constructor(fetch: (format: MatchFormat) => Promise<InsightsSummary> = fetchMyInsights) {
		this.#fetch = fetch;
	}

	/**
	 * Load the insights of `player`, the signed-in player's own code, in `format`, or clear them for
	 * `null`. The request names no player, so the caller passes a code only on that player's own
	 * page. Never rejects. Resolves `true` when the answer was kept, and `false` when a later
	 * `load` or `cancel()` dropped it.
	 */
	async load(player: string | null, format: MatchFormat): Promise<boolean> {
		const run = ++this.#run;
		if (player !== this.#player) this.#reads = {};
		this.#player = player;
		this.#format = format;
		this.summary = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		const reads = this.#reads;
		const read = (reads[format] ??= this.#read(format));
		if (read.summary) {
			this.summary = read.summary;
			this.status = 'ready';
			return true;
		}
		this.status = 'loading';
		try {
			const summary = await read.answer;
			if (run !== this.#run) return false;
			this.summary = summary;
			this.status = 'ready';
			return true;
		} catch (error) {
			if (reads[format] === read) delete reads[format];
			if (run !== this.#run) return false;
			// Anything that is not an AppError (such as a response we could not read) is on our side.
			this.errorKind = isAppError(error) ? error.kind : 'server';
			this.status = 'error';
			return true;
		}
	}

	/** Load again, after a failure. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#player !== null && (await this.load(this.#player, this.#format));
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}

	#read(format: MatchFormat): Read {
		const read: Read = {
			summary: null,
			answer: this.#fetch(format).then((summary) => (read.summary = summary))
		};
		return read;
	}
}
