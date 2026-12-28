import { failureText } from './place-text.js';
import {
	PLACE_DEPTH,
	searchByPlace,
	type PlaceQuery,
	type PlaceResult,
	type PlaceSearchFn,
	type PlayerHit,
	type SearchFailure
} from './search.js';

/** A list as the player left it: what was searched and every row loaded so far. */
export type KeptPlayers = {
	query: PlaceQuery;
	items: PlayerHit[];
	/** How many players the backend sent for it, which is where the next page starts. */
	sent: number;
	hasMore: boolean;
};

type Page = Extract<PlaceResult, { ok: true }>;
type Failure = { ok: false; message: string };

const failure = (kind: SearchFailure, seconds = 0): Failure => ({
	ok: false,
	message: failureText(kind, seconds)
});

/**
 * The players of a place (frontend#1000), a page at a time, in the backend's order. It asks only
 * when `search` or `more` is called: an account has 100 of these searches a day. A newer `search`
 * wins and cancels the one before it, and nothing lands after `cancel()`. Show more keeps its own
 * state, so a failure there keeps the rows.
 *
 * After a 429 nothing is sent until the wait is over, and nothing is sent by itself then. The wait
 * is this list's own: the search by name has one of its own.
 */
export class PlacePlayers {
	status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	items = $state.raw<PlayerHit[]>([]);
	/** What the list, or the failure, is for. Null before a search. */
	query = $state.raw<PlaceQuery | null>(null);
	/** Why the search failed. Empty unless `status` is `error`. */
	message = $state('');
	/** `loading` while `more()` is out, `error` when it failed. */
	moreStatus = $state<'idle' | 'loading' | 'error'>('idle');
	/** Why the last `more()` failed. Empty unless `moreStatus` is `error`. */
	moreMessage = $state('');
	/** A rating shown is a demonstration one, as the backend says. */
	demonstration = $derived(
		this.items.some((hit) => hit.ratings?.some((rating) => rating.demonstration))
	);

	#search: PlaceSearchFn;
	#more = $state(false);
	#sent = $state(0);
	#run = 0;
	#controller: AbortController | null = null;
	/** When the wait after a 429 ends, by the device's clock. */
	#blockedUntil = 0;

	constructor(search: PlaceSearchFn = searchByPlace) {
		this.#search = search;
	}

	/** True while the backend says that more players follow. */
	get hasMore(): boolean {
		return this.status === 'ready' && this.#more;
	}

	/** The backend sent as many players as it lists for a place, so there can be others. */
	get full(): boolean {
		return this.#sent >= PLACE_DEPTH;
	}

	/** True while the first page of this very search is out. */
	isOut({ region, city, q }: PlaceQuery): boolean {
		const out = this.status === 'loading' ? this.query : null;
		return out !== null && out.region === region && out.city === city && out.q === q;
	}

	/**
	 * Clear the list and read the first page. Never rejects. True once its answer is in, a failure
	 * included, and false when a later `search` or `cancel()` dropped it.
	 */
	async search(query: PlaceQuery): Promise<boolean> {
		this.#show('loading', query);
		const answer = await this.#ask(query, 0);
		if (answer === null) return false;
		if (!answer.ok) {
			this.message = answer.message;
			this.status = 'error';
			return true;
		}
		this.items = answer.items;
		this.#sent = answer.sent;
		this.#more = answer.hasMore;
		this.status = 'ready';
		return true;
	}

	/**
	 * Append the next page. Resolves with the index of the first new row, so the page can move
	 * focus there, with null when nothing was added, and with `'dropped'` when a later `search` or
	 * `cancel()` dropped the answer.
	 */
	async more(): Promise<number | 'dropped' | null> {
		if (!this.hasMore || !this.query || this.moreStatus === 'loading') return null;
		const first = this.items.length;
		this.moreStatus = 'loading';
		this.moreMessage = '';
		const answer = await this.#ask(this.query, this.#sent);
		if (answer === null) return 'dropped';
		if (!answer.ok) {
			this.moreMessage = answer.message;
			this.moreStatus = 'error';
			return null;
		}
		this.items = [...this.items, ...answer.items];
		this.#sent += answer.sent;
		// An empty page means that the list got shorter: stop offering more.
		this.#more = answer.hasMore && answer.sent > 0;
		this.moreStatus = 'idle';
		return answer.items.length > 0 ? first : null;
	}

	/** Cancel what is out, such as when the page goes away. */
	cancel(): void {
		this.#run++;
		this.#controller?.abort();
		this.#controller = null;
	}

	/** The list as it is now, to keep for Back. Null unless it has loaded. */
	get kept(): KeptPlayers | null {
		if (this.status !== 'ready' || !this.query) return null;
		return { query: this.query, items: this.items, sent: this.#sent, hasMore: this.#more };
	}

	/** Forget the list and cancel what is out, as before the first search. */
	clear(): void {
		this.cancel();
		this.#show('idle', null);
	}

	/** Show a kept list again, with no read. */
	restore(kept: KeptPlayers): void {
		this.cancel();
		this.#show('ready', kept.query);
		this.items = kept.items;
		this.#sent = kept.sent;
		this.#more = kept.hasMore;
	}

	/** A list of its own for `query`, with nothing in it yet. */
	#show(status: 'idle' | 'loading' | 'ready', query: PlaceQuery | null): void {
		this.query = query;
		this.items = [];
		this.#sent = 0;
		this.#more = false;
		this.message = '';
		this.moreStatus = 'idle';
		this.moreMessage = '';
		this.status = status;
	}

	/** One page, or why there is none. Null for an answer that nobody waits for any more. */
	async #ask(query: PlaceQuery, offset: number): Promise<Page | Failure | null> {
		this.cancel();
		const left = Math.ceil((this.#blockedUntil - Date.now()) / 1000);
		if (left > 0) return failure('throttled', left);
		const run = this.#run;
		const controller = new AbortController();
		this.#controller = controller;
		let result: PlaceResult;
		try {
			result = await this.#search(offset > 0 ? { ...query, offset } : query, {
				signal: controller.signal
			});
		} catch {
			result = { ok: false, kind: 'other', retryAfter: null };
		}
		if (run !== this.#run) return null;
		this.#controller = null;
		if (result.ok) {
			// Players came and none could be read, so "No players found" would not be true.
			const unread = offset === 0 && result.sent > 0 && result.items.length === 0;
			return unread ? failure('other') : result;
		}
		const wait = result.retryAfter && result.retryAfter > 0 ? result.retryAfter : 60;
		if (result.kind === 'throttled') this.#blockedUntil = Date.now() + wait * 1000;
		return failure(result.kind, wait);
	}
}
