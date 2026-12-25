import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import type { OwnInsightStatus } from './own-insight-view.svelte.js';

/** One format's read: still out, or answered. A failed one is not kept. */
type Read<T> = { answer: Promise<T | null>; settled: { value: T | null } | null };

/**
 * One read per format about the signed-in player, for a section of their own Insights page that
 * follows the format pick (frontend#788, #798). Each format is read once for as long as it is
 * loaded for the same player. `hidden` is an answer of `null`. A newer `load` wins: an answer for
 * another player, or one that lands after `cancel()`, is dropped, and one for a format no longer
 * picked waits until that format is picked again.
 */
export class OwnFormatView<T> {
	status = $state<OwnInsightStatus>('idle');
	/** Null unless `status` is `ready`. */
	answer = $state.raw<T | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: (player: string, format: MatchFormat) => Promise<T | null>;
	#player: string | null = null;
	#format: MatchFormat = 'doubles';
	/** The reads of `#player`. A new player gets a new object, so a late answer changes nothing. */
	#reads: Partial<Record<MatchFormat, Read<T>>> = {};

	constructor(fetch: (player: string, format: MatchFormat) => Promise<T | null>) {
		this.#fetch = fetch;
	}

	/**
	 * Load the answer for `player`, the signed-in player's own code, in `format`, or clear it for
	 * `null`. The backend answers about the signed-in player only, so the caller passes a code only
	 * on that player's own page. Never rejects. Resolves `true` when the answer was kept, and `false`
	 * when a later `load` or `cancel()` dropped it.
	 */
	async load(player: string | null, format: MatchFormat): Promise<boolean> {
		const run = ++this.#run;
		if (player !== this.#player) this.#reads = {};
		this.#player = player;
		this.#format = format;
		this.answer = null;
		this.errorKind = null;
		if (player === null) {
			this.status = 'idle';
			return true;
		}
		const reads = this.#reads;
		const read = (reads[format] ??= this.#read(player, format));
		if (read.settled) {
			this.#show(read.settled.value);
			return true;
		}
		this.status = 'loading';
		try {
			const answer = await read.answer;
			if (run !== this.#run) return false;
			this.#show(answer);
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

	#show(answer: T | null): void {
		this.answer = answer;
		this.status = answer === null ? 'hidden' : 'ready';
	}

	#read(player: string, format: MatchFormat): Read<T> {
		const read: Read<T> = {
			settled: null,
			answer: this.#fetch(player, format).then((value) => {
				read.settled = { value };
				return value;
			})
		};
		return read;
	}
}
