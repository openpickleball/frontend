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
	/** A void that this page saw running, or started, has finished. Not one that was over before. */
	onfinished?: () => void;
};

export class VoidPoller extends Poller<UploadVoid | null> {
	#open = false;

	constructor(
		file: string,
		{ read = (code) => getUploadVoid(code), onfinished }: VoidPollerOptions = {}
	) {
		super({
			read: () => read(file),
			goesOn: (run) => run?.status === 'running',
			onread: (run) => {
				if (run?.status === 'running') this.#open = true;
				else if (run && this.#open) {
					this.#open = false;
					onfinished?.();
				}
			}
		});
	}

	/** Shows a void that has just started, and follows it. A read that is out is dropped. */
	follow(run: UploadVoid): void {
		this.stop();
		this.#open = true;
		this.value = run;
		this.start();
	}
}
