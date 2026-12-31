import { toAppError } from '#lib/api/index.js';
import type { RowMatch } from '#lib/features/matches/index.js';
import { matchesLoadFailed } from './copy.js';
import { clubMatches, settingsStamp, type ClubMatchesPage } from './services.js';

/** The matches as the player left them, for Back and Forward. */
export type KeptMatches = {
	items: RowMatch[];
	/** How many rows the backend sent, which can be more than `items` has. */
	sent: number;
	hasMore: boolean;
};

const NONE: KeptMatches = { items: [], sent: 0, hasMore: false };

/**
 * The matches played at a club (frontend#993), a page at a time, in the backend's order. An account has
 * 30 of these reads a minute and 300 a day, together with the club's members and rankings. After a 429
 * nothing is sent until the wait is over, and nothing is sent by itself then. The names are in memory
 * only.
 */
export class ClubMatches {
	status = $state<'loading' | 'ready' | 'error'>('loading');
	/** Why there is no list. Empty unless `status` is `error`. */
	message = $state('');
	/** `loading` while `more()` is out, `error` when it failed. */
	moreStatus = $state<'idle' | 'loading' | 'error'>('idle');
	/** Why the last `more()` failed. */
	moreMessage = $state('');
	#rows = $state.raw<KeptMatches>(NONE);
	/** The account and its settings from right before the first page was asked for. */
	#readFor: string | null = null;
	#controller: AbortController | null = null;
	#run = 0;
	#blockedUntil = 0;
	#club: string;
	#read: typeof clubMatches;

	constructor(club: string, read: typeof clubMatches = clubMatches) {
		this.#club = club;
		this.#read = read;
	}

	get items(): RowMatch[] {
		return this.#rows.items;
	}

	/** True while more matches follow. */
	get hasMore(): boolean {
		return this.status === 'ready' && this.#rows.hasMore;
	}

	/** Read the first page, with nothing shown until it is here. */
	async load(): Promise<void> {
		this.status = 'loading';
		await this.retry();
	}

	/** Try again after a failure, which shows until the answer is here. */
	async retry(): Promise<void> {
		this.cancel();
		this.#readFor = settingsStamp();
		const answer = await this.#ask(0);
		if (answer === null) return;
		if ('message' in answer) {
			this.message = answer.message;
			this.status = 'error';
			return;
		}
		this.#take(answer, NONE);
	}

	/**
	 * Add the next page. Resolves with the index of the first new row, so the page can move focus
	 * there, or with null when nothing was added.
	 */
	async more(): Promise<number | null> {
		if (!this.hasMore || this.moreStatus === 'loading') return null;
		const before = this.#rows;
		this.moreStatus = 'loading';
		this.moreMessage = '';
		const answer = await this.#ask(before.sent);
		if (answer === null) return null;
		if ('message' in answer) {
			this.moreMessage = answer.message;
			this.moreStatus = 'error';
			return null;
		}
		this.#take(answer, before);
		this.moreStatus = 'idle';
		return this.items.length > before.items.length ? before.items.length : null;
	}

	/** Drop what is out, such as when the page goes away. */
	cancel(): void {
		this.#run++;
		this.#controller?.abort();
		this.#controller = null;
		this.moreStatus = 'idle';
		this.moreMessage = '';
	}

	/**
	 * The list as it is now. Null unless it has loaded, and null once the player saved a setting after
	 * the first page was asked for: that can change which matches are listed, and `more()` reads none of
	 * the earlier rows again.
	 */
	get kept(): KeptMatches | null {
		return this.status === 'ready' && this.#readFor === settingsStamp() ? this.#rows : null;
	}

	/** Show a kept list again, with no read. Only for the stamp it was kept with (`kept-lists.ts`). */
	restore(kept: KeptMatches): void {
		this.cancel();
		this.#readFor = settingsStamp();
		this.#show(kept);
	}

	#show(rows: KeptMatches): void {
		this.#rows = rows;
		this.message = '';
		this.status = 'ready';
	}

	#take(page: ClubMatchesPage, before: KeptMatches): void {
		// The list can move between two pages, so a match can come twice.
		const added = page.items.filter(({ code }) => !before.items.some((row) => row.code === code));
		const sent = before.sent + page.items.length;
		// An empty page means that the list got shorter: stop offering more.
		const hasMore = page.items.length > 0 && sent < page.count;
		this.#show({ items: [...before.items, ...added], sent, hasMore });
	}

	/** One page, or why there is none. Null for an answer that nobody waits for any more. */
	async #ask(offset: number): Promise<ClubMatchesPage | { message: string } | null> {
		const left = Math.ceil((this.#blockedUntil - Date.now()) / 1000);
		if (left > 0) return { message: matchesLoadFailed({ kind: 'throttled', retryAfter: left }) };
		const run = ++this.#run;
		const controller = new AbortController();
		this.#controller = controller;
		try {
			const page = await this.#read(this.#club, offset, { signal: controller.signal });
			return run === this.#run ? page : null;
		} catch (cause) {
			if (run !== this.#run) return null;
			const error = toAppError(cause);
			if (error.kind === 'throttled') {
				const wait = error.retryAfter && error.retryAfter > 0 ? error.retryAfter : 60;
				this.#blockedUntil = Date.now() + wait * 1000;
			}
			return { message: matchesLoadFailed(error) };
		}
	}
}
