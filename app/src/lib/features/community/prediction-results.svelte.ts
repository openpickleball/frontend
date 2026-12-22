import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { fetchPredictionResults } from './services.js';
import type { PredictionResults } from './types.js';

export type PredictionResultsStatus = 'loading' | 'ready' | 'error';

/**
 * How the predictions turned out, for the Community page. A newer `load` wins, and an answer that
 * lands after `cancel()` is dropped.
 */
export class PredictionResultsView {
	status = $state<PredictionResultsStatus>('loading');
	/** Null unless `status` is `ready`. */
	results = $state.raw<PredictionResults | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: () => Promise<PredictionResults>;

	constructor(fetch: () => Promise<PredictionResults> = fetchPredictionResults) {
		this.#fetch = fetch;
	}

	/**
	 * Load the results. Never rejects. Resolves `true` when the answer was kept, and `false` when a
	 * later `load` or `cancel()` dropped it.
	 */
	async load(): Promise<boolean> {
		const run = ++this.#run;
		this.results = null;
		this.errorKind = null;
		this.status = 'loading';
		try {
			const found = await this.#fetch();
			if (run !== this.#run) return false;
			this.results = found;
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

	/** Load again after a failure. Resolves as `load` does. */
	retry(): Promise<boolean> {
		return this.load();
	}

	/** Drop an answer still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}
}
