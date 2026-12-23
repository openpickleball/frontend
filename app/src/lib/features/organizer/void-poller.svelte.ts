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
	/**
	 * Whether `value` is the void's state as far as the app can tell: the last read worked, and no
	 * send since then may have started a void. It stays true while an ordinary read is out. This is
	 * the one place that decides it.
	 */
	sure = $state(false);
	/** A read failed for good, and none has worked since. It stays true while Try again reads. */
	unread = $state(false);
	/** The `createdAt` of the last finished void that was handled. */
	#handled: string | null = null;
	#reads = 0;
	#onfinished: (() => void) | undefined;

	constructor(
		file: string,
		{ read = (code) => getUploadVoid(code), onfinished }: VoidPollerOptions = {}
	) {
		super({
			read: async () => {
				const mine = ++this.#reads;
				try {
					return await read(file);
				} catch (error) {
					if (mine === this.#reads) this.sure = false;
					throw error;
				}
			},
			goesOn: (run) => run?.status === 'running',
			onread: (run) => {
				this.#know();
				this.#handle(run, this.#reads === 1);
			},
			onfailed: () => (this.unread = true),
			onleave: () => {
				this.sure = false;
				this.unread = false;
			}
		});
		this.#onfinished = onfinished;
	}

	/** Shows a void that has just started, and follows it. A read that is out is dropped. */
	follow(run: UploadVoid): void {
		this.stop();
		this.value = run;
		this.#know();
		this.start();
		// After a lost answer it can be over already.
		this.#handle(run, false);
	}

	/**
	 * `value` may be old: a send had no clear answer, or the backend said that another void runs.
	 * A read that is out can be from before that, so it is dropped.
	 */
	readAfresh(): void {
		this.stop();
		this.sure = false;
		this.start();
	}

	#know(): void {
		this.sure = true;
		this.unread = false;
	}

	#handle(run: UploadVoid | null, silent: boolean): void {
		if (run?.status !== 'finished' || run.createdAt === this.#handled) return;
		this.#handled = run.createdAt;
		if (!silent) this.#onfinished?.();
	}
}
