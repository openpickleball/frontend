import { toAppError, type AppError } from '#lib/api/index.js';
import { MIN_SEARCH_LENGTH, SEARCH_DELAY } from '#lib/features/find-players/index.js';
import { membersLoadFailed } from './copy.js';
import { clubMembers, type ClubMember, type ClubMembersPage } from './services.js';

/** The rows of one list, and where its next page starts. */
type Rows = {
	items: ClubMember[];
	/** How many rows the backend sent, which can be more than `items` has. */
	sent: number;
	/** How many there are in all, as the last answer said. */
	count: number;
	hasMore: boolean;
};

/** A list as the player left it, for Back and Forward. */
export type KeptMembers = {
	/** What is in the search box. */
	text: string;
	rows: Rows;
	/** The whole list's first pages, when `rows` is a search. */
	all: Rows | null;
};

/** What to search for. Empty under the shortest text the backend takes, in characters as it counts. */
function wantedOf(text: string): string {
	const trimmed = text.trim();
	return [...trimmed].length < MIN_SEARCH_LENGTH ? '' : trimmed;
}

const NONE: Rows = { items: [], sent: 0, count: 0, hasMore: false };

/**
 * The members of a club (frontend#993), a page at a time, in the backend's order, with a search by
 * name as the player types. Only the newest text gets an answer. The whole list is kept while a search
 * shows, so clearing the box reads nothing, except after a change, which drops it: an account has 30
 * of these reads a minute and 300 a day, together with the reads of clubs' rankings and matches.
 *
 * After a 429 nothing is sent until the wait is over, and nothing is sent by itself then. The text and
 * the names are in memory only.
 */
export class ClubMembers {
	status = $state<'loading' | 'ready' | 'error'>('loading');
	/** What is in the search box. */
	text = $state('');
	/** Why there is no list. Empty unless `status` is `error`. */
	message = $state('');
	/** There was something to search in. True from then on, so the box never goes from under the focus. */
	searchable = $state(false);
	/** The list for the text is waiting or out. The rows are still the ones from before it. */
	pending = $state(false);
	/** `loading` while `more()` is out, `error` when it failed. */
	moreStatus = $state<'idle' | 'loading' | 'error'>('idle');
	/** Why the last `more()` failed. */
	moreMessage = $state('');
	#rows = $state.raw<Rows>(NONE);
	/** The text the rows are for. Empty for the whole list. */
	#shown = $state('');
	/** The text the rows should be for, once its answer is here. */
	#wanted = '';
	/** The whole list as it was before a search. */
	#all: Rows | null = null;
	/** A first page is waiting or out. */
	#asking = false;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#controller: AbortController | null = null;
	#run = 0;
	#blockedUntil = 0;
	#club: string;
	#read: typeof clubMembers;

	constructor(club: string, read: typeof clubMembers = clubMembers) {
		this.#club = club;
		this.#read = read;
	}

	get items(): ClubMember[] {
		return this.#rows.items;
	}

	/** True while more members follow. */
	get hasMore(): boolean {
		return this.status === 'ready' && this.#rows.hasMore;
	}

	/** How many names match, as the backend counts them. Null while the whole list shows. */
	get found(): number | null {
		return this.status === 'ready' && this.#shown !== '' ? this.#rows.count : null;
	}

	/** Read the first page, with nothing shown until it is here. */
	async load(): Promise<void> {
		this.#rows = NONE;
		this.status = 'loading';
		await this.reload();
	}

	/** Read the first page again, such as after a change, with the rows as they are until then. */
	async reload(): Promise<void> {
		this.#stop();
		this.#all = null;
		await this.#first();
	}

	/** Try again after a failure. */
	async retry(): Promise<void> {
		this.#stop();
		await this.#first();
	}

	/** The text in the box changed. */
	query(text: string): void {
		this.text = text;
		const wanted = wantedOf(text);
		if (wanted === this.#wanted) return;
		this.#wanted = wanted;
		this.#stop();
		if (wanted === '') {
			if (this.#all) this.#show(this.#all);
			else {
				// A change dropped it, or it never came. What the old search found is not said meanwhile.
				this.pending = true;
				void this.#first();
			}
			return;
		}
		this.#asking = true;
		this.pending = true;
		this.#timer = setTimeout(() => void this.#first(), SEARCH_DELAY);
	}

	/**
	 * Add the next page. Resolves with the index of the first new row, so the page can move focus
	 * there, or with null when nothing was added.
	 */
	async more(): Promise<number | null> {
		if (!this.hasMore || this.#asking || this.moreStatus === 'loading') return null;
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
		// The list can move between two pages, so a member can come twice.
		const added = answer.items.filter(
			({ code }) => !before.items.some((item) => item.code === code)
		);
		this.#take(answer, [...before.items, ...added], before.sent);
		this.moreStatus = 'idle';
		return added.length > 0 ? before.items.length : null;
	}

	/** Cancel what waits or is out, such as when the page goes away. */
	cancel(): void {
		this.#stop();
	}

	/** The list as it is now. Null unless it has loaded, for the text in the box. */
	get kept(): KeptMembers | null {
		if (this.status !== 'ready' || this.#asking) return null;
		return { text: this.text, rows: this.#rows, all: this.#all };
	}

	/** Show a kept list again, with no read. */
	restore(kept: KeptMembers): void {
		this.#stop();
		this.text = kept.text;
		this.#wanted = wantedOf(kept.text);
		this.#all = kept.all;
		this.#show(kept.rows);
	}

	#show(rows: Rows): void {
		this.#rows = rows;
		this.#shown = this.#wanted;
		if (this.#wanted === '') this.#all = rows;
		if (rows.items.length > 0 || this.text !== '') this.searchable = true;
		this.message = '';
		this.status = 'ready';
	}

	#take(page: ClubMembersPage, items: ClubMember[], before: number): void {
		const sent = before + page.items.length;
		// An empty page means that the list got shorter: stop offering more.
		const hasMore = page.items.length > 0 && sent < page.count;
		this.#show({ items, sent, count: page.count, hasMore });
	}

	/** Nothing that waits or is out may land any more. */
	#stop(): void {
		clearTimeout(this.#timer);
		this.#run++;
		this.#controller?.abort();
		this.#controller = null;
		this.#asking = false;
		this.pending = false;
		this.moreStatus = 'idle';
		this.moreMessage = '';
	}

	/** The first page for the text that is wanted. */
	async #first(): Promise<void> {
		this.#asking = true;
		const answer = await this.#ask(0);
		if (answer === null) return;
		this.#asking = false;
		this.pending = false;
		if ('message' in answer) {
			this.#rows = NONE;
			this.message = answer.message;
			this.status = 'error';
			return;
		}
		this.#take(answer, answer.items, 0);
	}

	/** One page, or why there is none. Null for an answer that nobody waits for any more. */
	async #ask(offset: number): Promise<ClubMembersPage | { message: string } | null> {
		const left = Math.ceil((this.#blockedUntil - Date.now()) / 1000);
		if (left > 0) return { message: membersLoadFailed({ kind: 'throttled', retryAfter: left }) };
		const run = ++this.#run;
		const controller = new AbortController();
		this.#controller = controller;
		const query = {
			...(this.#wanted === '' ? {} : { q: this.#wanted }),
			...(offset > 0 ? { offset } : {})
		};
		try {
			const page = await this.#read(this.#club, query, { signal: controller.signal });
			return run === this.#run ? page : null;
		} catch (cause) {
			if (run !== this.#run) return null;
			const error: AppError = toAppError(cause);
			if (error.kind === 'throttled') {
				const wait = error.retryAfter && error.retryAfter > 0 ? error.retryAfter : 60;
				this.#blockedUntil = Date.now() + wait * 1000;
			}
			return { message: membersLoadFailed(error) };
		}
	}
}
