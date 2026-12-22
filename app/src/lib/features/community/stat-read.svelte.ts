import { isAppError, type AppErrorKind } from '#lib/api/index.js';

export type StatReadStatus = 'loading' | 'ready' | 'error';

/**
 * One stat's read on the Community page. Each section has its own, so a failure of one never hides
 * another. A newer `load` wins, and an answer that lands after `cancel()` is dropped.
 */
export class StatRead<T> {
	status = $state<StatReadStatus>('loading');
	/** Null unless `status` is `ready`. */
	value = $state.raw<T | null>(null);
	/** Why the load failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);

	#run = 0;
	#fetch: () => Promise<T>;

	constructor(fetch: () => Promise<T>) {
		this.#fetch = fetch;
	}

	/**
	 * Load the stat. Never rejects. Resolves `true` when the answer was kept, and `false` when a
	 * later `load` or `cancel()` dropped it.
	 */
	async load(): Promise<boolean> {
		const run = ++this.#run;
		this.value = null;
		this.errorKind = null;
		this.status = 'loading';
		try {
			const found = await this.#fetch();
			if (run !== this.#run) return false;
			this.value = found;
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
