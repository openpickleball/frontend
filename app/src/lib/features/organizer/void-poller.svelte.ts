/**
 * Follows the void of a whole upload, whoever of the organizer's members started it, until it has
 * finished. The value is null when no member voided the upload. The timing, the account and the
 * errors are `Poller`'s.
 */
import type { UploadVoid } from '#lib/domain/index.js';
import { Poller } from './poller.svelte.js';
import { getUploadVoid } from './services.js';

export type VoidPollerOptions = {
	/** Stands in for `getUploadVoid`. */
	read?: (file: string) => Promise<UploadVoid | null>;
	/**
	 * A finished void that was not handled yet, once for each. One that the very first read finds
	 * was over when the page opened, so it says nothing.
	 */
	onfinished?: () => void;
};

export class VoidPoller extends Poller<UploadVoid | null> {
	/** The `createdAt` of the last finished void that was handled. */
	#handled: string | null = null;
	#reads = 0;
	#onfinished: (() => void) | undefined;

	constructor(
		file: string,
		{ read = (code) => getUploadVoid(code), onfinished }: VoidPollerOptions = {}
	) {
		super({
			read: () => {
				this.#reads += 1;
				return read(file);
			},
			goesOn: (run) => run?.status === 'running',
			onread: (run) => this.#handle(run, this.#reads === 1)
		});
		this.#onfinished = onfinished;
	}

	/** Shows a void that has just started, and follows it. A read that is out is dropped. */
	follow(run: UploadVoid): void {
		this.stop();
		this.value = run;
		this.start();
		// After a lost answer it can be over already.
		this.#handle(run, false);
	}

	#handle(run: UploadVoid | null, silent: boolean): void {
		if (run?.status !== 'finished' || run.createdAt === this.#handled) return;
		this.#handled = run.createdAt;
		if (!silent) this.#onfinished?.();
	}
}
