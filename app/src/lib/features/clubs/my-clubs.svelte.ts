import { isAgreementsRequired, toAppError, type AppErrorKind } from '#lib/api/index.js';
import { myMemberships, type MyClub } from './memberships.js';

/**
 * The clubs the signed-in player is in, for Home and Simple Home (frontend#993). Not
 * `session.clubs`, which are the ones the account is an admin of. It fits `ProfileSection`, so the
 * profile can wait for it. A newer `load` wins, and an answer that lands after `cancel()` is
 * dropped. A failure is never an empty list.
 */
export class MyClubs {
	status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	/** In the order sent, the home club first. Empty unless `status` is `ready`. */
	clubs = $state.raw<MyClub[]>([]);
	/** Why the read failed. Null unless `status` is `error`. */
	errorKind = $state<AppErrorKind | null>(null);
	/** The updated terms kept the clubs from being read. */
	held = $state(false);

	#run = 0;
	#code: string | null = null;
	#read: () => Promise<MyClub[]>;

	constructor(read: () => Promise<MyClub[]> = () => myMemberships()) {
		this.#read = read;
	}

	/** Whether Home says anything about clubs: the player has one, or the read failed. */
	get shown(): boolean {
		return this.status === 'error' || this.clubs.length > 0;
	}

	/**
	 * Clear the clubs and read them again, or only clear them for `null`. The request names no
	 * player, so pass a code only on the player's own page. Never rejects. Resolves `false` when a
	 * later `load` or `cancel()` dropped the answer.
	 */
	async load(code: string | null): Promise<boolean> {
		this.#code = code;
		this.clubs = [];
		this.#failed(null);
		this.status = code === null ? 'idle' : 'loading';
		return this.#ask();
	}

	/** Read again after a failure, which stays until the answer. Resolves as `load` does. */
	async retry(): Promise<boolean> {
		return this.#code !== null && (await this.#ask());
	}

	/** Drop answers still in flight, such as when the page goes away. */
	cancel(): void {
		this.#run++;
	}

	async #ask(): Promise<boolean> {
		const run = ++this.#run;
		if (this.#code === null) return true;
		try {
			const clubs = await this.#read();
			if (run !== this.#run) return false;
			this.clubs = clubs;
			this.#failed(null);
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run) return false;
			this.#failed(error);
			this.status = 'error';
		}
		return true;
	}

	#failed(error: unknown): void {
		this.errorKind = error === null ? null : toAppError(error).kind;
		this.held = isAgreementsRequired(error);
	}
}
