import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { parsePlayerCode } from '#lib/domain/index.js';
import { fetchHeadToHead, fetchPartnerStats } from './services.js';
import type { StatsStatus } from './stats.svelte.js';
import type { HeadToHead, PartnerStats } from './types.js';

/** `fetchPartnerStats` by default. `null` when the backend has none to show (a 404). */
export type PartnerStatsFetcher = (code: string) => Promise<PartnerStats | null>;

/** `fetchHeadToHead` by default: `code`'s record against `opponent`. `null` on a 404. */
export type HeadToHeadFetcher = (code: string, opponent: string) => Promise<HeadToHead | null>;

/** Any failure that is not an `AppError` (such as a response we could not read) is on our side. */
const kindOf = (error: unknown): AppErrorKind => (isAppError(error) ? error.kind : 'server');

/**
 * A player's record with each partner, for their profile. The same states as `PlayerStatsView`:
 * `hidden` is the 404, which the backend sends alike for an unknown code, an inactive account and
 * partners kept private. A newer `load` wins, and an answer for an earlier code, or one that lands
 * after `cancel()`, is dropped. It fits `ProfileSection`, so the profile can wait for it.
 */
export class PartnerStatsView {
	status = $state<StatsStatus>('idle');
	/** Null unless `status` is `ready`. */
	stats = $state.raw<PartnerStats | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: PartnerStatsFetcher;
	#code: string | null = null;

	constructor(fetch: PartnerStatsFetcher = fetchPartnerStats) {
		this.#fetch = fetch;
	}

	/**
	 * Load the partners for `code`. Never rejects. Resolves `true` when the answer was kept, and
	 * `false` when a later `load` or `cancel()` dropped it.
	 */
	async load(code: string): Promise<boolean> {
		const run = ++this.#run;
		this.#code = code;
		this.stats = null;
		this.errorKind = null;
		this.status = 'loading';
		try {
			const found = await this.#fetch(code);
			if (run !== this.#run) return false;
			this.stats = found;
			this.status = found ? 'ready' : 'hidden';
		} catch (error) {
			if (run !== this.#run) return false;
			this.errorKind = kindOf(error);
			this.status = 'error';
		}
		return true;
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

/**
 * The signed-in player's record against the profile's player, read from the viewer's side. It
 * fits `ProfileSection`: `load(code)` first asks `viewer` for the signed-in player's code, and
 * stays `idle`, with no request, when there is none, when `code` does not parse, and when it is the
 * viewer's own. Otherwise it reads `viewer`'s record against `code`. A later `load` or `cancel()`
 * drops a late answer, including one still waiting on `viewer`.
 */
export class HeadToHeadView {
	status = $state<StatsStatus>('idle');
	/** Null unless `status` is `ready`. */
	record = $state.raw<HeadToHead | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);
	/**
	 * The signed-in player's code the record was read for. Null while `status` is `idle`, and from
	 * the start of each load until your code is read.
	 */
	viewer = $state<string | null>(null);

	#run = 0;
	#fetch: HeadToHeadFetcher;
	#viewer: () => Promise<string | null>;
	#code: string | null = null;

	constructor({
		viewer,
		fetch = fetchHeadToHead
	}: {
		/**
		 * The signed-in player's code, or null when the account has none. A rejection is a failure:
		 * the view keeps its kind and offers Try again.
		 */
		viewer: () => Promise<string | null>;
		fetch?: HeadToHeadFetcher;
	}) {
		this.#viewer = viewer;
		this.#fetch = fetch;
	}

	/** Load the record against `code`. Never rejects. Resolves as `PartnerStatsView.load` does. */
	async load(code: string): Promise<boolean> {
		const run = ++this.#run;
		this.#code = code;
		this.record = null;
		this.errorKind = null;
		this.viewer = null;
		this.status = 'loading';
		try {
			// A failed read of your own player is a failure like any other, with Try again.
			const viewer = await this.#viewer();
			if (run !== this.#run) return false;
			const opponent = parsePlayerCode(code);
			if (viewer === null || !opponent.ok || opponent.value === viewer) {
				this.viewer = null;
				this.status = 'idle';
				return true;
			}
			this.viewer = viewer;
			const found = await this.#fetch(viewer, opponent.value);
			if (run !== this.#run) return false;
			this.record = found;
			this.status = found ? 'ready' : 'hidden';
		} catch (error) {
			if (run !== this.#run) return false;
			this.errorKind = kindOf(error);
			this.status = 'error';
		}
		return true;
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
