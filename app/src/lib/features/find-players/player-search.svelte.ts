/**
 * The state of one name search, built with runes: the Players page's, and each player slot's in
 * the record form.
 *
 * `query(text)` is called on every change of the text. It waits for the player to pause, asks the backend
 * once, and keeps only the newest answer: an older request is cancelled, and if its answer still
 * arrives it is ignored. While the next answer loads, only the old results that still match the
 * text stay up. After a 429 it does not ask again until the wait is over, then searches again.
 *
 * With `code`, text that looks like an OPEN code is not searched as a name: a whole code is
 * looked up the same way (after a pause, newest answer only, 429 aware), and part of one settles
 * `'hint'` and sends nothing.
 */
import { CODE_TYPES, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import {
	MIN_SEARCH_LENGTH,
	searchPlayers,
	waitText,
	type PlayerHit,
	type SearchFn,
	type SearchOptions,
	type SearchResult
} from './search.js';

export type SearchStatus =
	'idle' | 'loading' | 'results' | 'empty' | 'throttled' | 'error' | 'hint';

/** How long the Players page waits after the last change. */
export const SEARCH_DELAY = 300;

/** Every string the search writes. */
export type SearchMessages = {
	/** Nobody matched the name. */
	empty: string;
	/** A 429, before the wait: "Too many searches. Try again" then "in 20 seconds." */
	throttled: string;
	signedOut: string;
	offline: string;
	invalid: string;
	/** Anything else, including a search that threw. */
	generic: string;
};

/** The Players page's wording. */
export const PLAYERS_SEARCH_MESSAGES: SearchMessages = {
	empty: 'No players found. Check the spelling, or search by OPEN code.',
	throttled: 'Too many searches. Try again',
	signedOut: "You're signed out. Sign in again to search.",
	offline: "We can't reach the server. Check your connection and try again.",
	invalid: 'That search is not valid. Try a different name.',
	generic: "We couldn't search just now. Try again."
};

/** How to treat text that looks like an OPEN code. */
export type CodeSearch = {
	/** Does the text look like a code, whole or part? */
	looksLike: (text: string) => boolean;
	/** Find the player with this code: one item, or none. */
	lookup: (code: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;
	/** Shown for part of a code. A whole code with a wrong check character says so instead. */
	partial: string;
	/** Shown when no player has the code. */
	notFound: string;
};

/** Does the name still fit the text? Every typed word is somewhere in it, in any case. */
export function nameMatches(name: string, text: string): boolean {
	const haystack = name.toLowerCase();
	return text
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.every((word) => haystack.includes(word));
}

export type PlayerSearchOptions = {
	search?: SearchFn;
	/** How long to wait after the last keystroke, in milliseconds. */
	delay?: number;
	/** The clock, in milliseconds. For tests. */
	now?: () => number;
	/** Text that is a complete code is not a name, so it is not searched. Ignored with `code`. */
	skip?: (text: string) => boolean;
	/** Look up text that looks like a code, instead of skipping it. */
	code?: CodeSearch;
	/** The wording. The Players page's by default. */
	messages?: SearchMessages;
};

/** A player code without its hyphens: the P and eight characters. */
const PREFIXED_CODE_LENGTH = CODE_TYPES.player.length + 1;

/** The longest wait a timer can hold, in whole seconds. A longer one would fire at once. */
const MAX_WAIT_SECONDS = Math.floor(2_147_483_647 / 1000);

/**
 * How long to wait after a 429, in seconds. No wait, or none left (`Retry-After: 0` or a date in
 * the past), is a minute, as `waitText` says; otherwise the search would ask again at once, in a
 * loop. A wait too long for a timer is cut to the longest one.
 */
function waitSeconds(retryAfter: number | null): number {
	if (retryAfter === null || retryAfter <= 0) return 60;
	return Math.min(Math.ceil(retryAfter), MAX_WAIT_SECONDS);
}

/** One request: a name search, or a code lookup. */
type Request = { kind: 'name'; text: string } | { kind: 'code'; code: PlayerCode };

export class PlayerSearch {
	status = $state<SearchStatus>('idle');
	items = $state.raw<PlayerHit[]>([]);
	/** What to tell the player when there is nothing to pick. */
	message = $state('');
	/**
	 * A search for the current text is waiting or under way. `items` may then be old results
	 * filtered to the text, not an answer, so a page should not announce how many there are.
	 */
	pending = $state(false);

	#search: SearchFn;
	#delay: number;
	#now: () => number;
	#skip: (text: string) => boolean;
	#code: CodeSearch | null;
	#messages: SearchMessages;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#retryTimer: ReturnType<typeof setTimeout> | null = null;
	#text = '';
	#controller: AbortController | null = null;
	#round = 0;
	#blockedUntil = 0;
	#blockedMessage = '';

	constructor(options: PlayerSearchOptions = {}) {
		this.#search = options.search ?? searchPlayers;
		this.#delay = options.delay ?? SEARCH_DELAY;
		this.#now = options.now ?? Date.now;
		this.#skip = options.skip ?? (() => false);
		this.#code = options.code ?? null;
		this.#messages = options.messages ?? PLAYERS_SEARCH_MESSAGES;
	}

	/** The text changed. Search for it once the player pauses. */
	query(text: string): void {
		const trimmed = text.trim();
		this.#cancel();
		this.#text = trimmed;
		if (trimmed.length < MIN_SEARCH_LENGTH) {
			this.#reset();
			return;
		}
		let request: Request = { kind: 'name', text: trimmed };
		if (this.#code) {
			const read = this.#readCode(trimmed, this.#code);
			if (read.kind === 'hint') {
				this.#settle('hint', read.message, []);
				return;
			}
			request = read;
		} else if (this.#skip(trimmed)) {
			this.#reset();
			return;
		}
		if (this.#now() < this.#blockedUntil) {
			this.#settle('throttled', this.#blockedMessage, []);
			return;
		}
		// Old results stay up while the new ones load, so the list does not flicker. A player who
		// no longer fits the text goes at once, so they cannot be picked by mistake.
		if (request.kind === 'code') {
			// A name's results never fit a code.
			if (this.items.length > 0) this.#settle('loading', '', []);
		} else if (this.items.length > 0) {
			const still = this.items.filter((hit) => nameMatches(hit.name, trimmed));
			if (still.length !== this.items.length) this.items = still;
			if (still.length === 0) this.status = 'loading';
		}
		// The Players page (the one with a code search) says it is searching at once, so an old
		// hint or message is not left up while the new text waits. The record form keeps its own
		// behavior: its slot words the wait itself.
		if (this.#code && this.items.length === 0) this.#settle('loading', '', []);
		this.pending = true;
		this.#timer = setTimeout(() => void this.#run(request), this.#delay);
	}

	/**
	 * What the text is, with a code search: a name, a whole code to look up, or a hint. Text that
	 * starts with the prefix and is short of a whole code is part of one: it is never read as a
	 * whole code typed without its prefix. A whole code with a wrong check character or the wrong
	 * prefix gets the domain's message for it.
	 *
	 * The domain reads O as 0 and I or L as 1, so a code typed with those letters is a code too:
	 * text that starts with "P-" and has no space, or text with a digit that is prefixed or as
	 * long as a code, so a short name such as "Jo3" stays a name. Such text is looked up when the
	 * domain accepts it. Otherwise, unless it starts with "P-", it is a name, such as "Bill 2024".
	 * A code with no digit typed without "P-", such as "PABCDEFGH", is searched as a name: it
	 * reads the same as a one-word name.
	 */
	#readCode(text: string, code: CodeSearch): Request | { kind: 'hint'; message: string } {
		const upper = text.toUpperCase();
		const compact = upper.replaceAll(' ', '').replaceAll('-', '');
		const prefixed = /^P[- ]/.test(upper);
		// "P-" with no space is a code's shape, as `looksLikeCode` has it, even with look-alikes
		// and no digit. "P " is not: "P Smith" is a name.
		const dashed = upper.startsWith('P-') && !upper.includes(' ');
		const mapped = code.looksLike(upper.replace(/[ILO]/g, (c) => (c === 'O' ? '0' : '1')));
		const lookalike =
			mapped &&
			(dashed || (/\d/.test(text) && (prefixed || compact.length >= CODE_TYPES.player.length)));
		const looks = code.looksLike(text);
		if (!looks && !lookalike) return { kind: 'name', text };
		if ((looks || dashed) && prefixed && compact.length < PREFIXED_CODE_LENGTH) {
			return { kind: 'hint', message: code.partial };
		}
		const parsed = parsePlayerCode(text);
		if (parsed.ok) return { kind: 'code', code: parsed.value };
		// A code only through the look-alike letters, that the domain does not take, is a name,
		// such as "Bill 2024".
		if (!looks && !dashed) return { kind: 'name', text };
		// Eight characters starting with P is most likely a code typed without hyphens and one
		// short, so the player is still typing. (When it parses, it is looked up above: it is a
		// whole code without its prefix, which the backend takes.)
		if (compact.length === CODE_TYPES.player.length && compact.startsWith('P')) {
			return { kind: 'hint', message: code.partial };
		}
		const { reason, message } = parsed.error;
		return {
			kind: 'hint',
			message: reason === 'bad_check' || reason === 'wrong_prefix' ? message : code.partial
		};
	}

	/** Forget the results and any search under way. */
	clear(): void {
		this.#cancel();
		if (this.#retryTimer) clearTimeout(this.#retryTimer);
		this.#retryTimer = null;
		this.#text = '';
		this.#reset();
	}

	#reset(): void {
		this.#settle('idle', '', []);
	}

	#settle(status: SearchStatus, message: string, items: PlayerHit[]): void {
		this.pending = status === 'loading';
		this.status = status;
		this.message = message;
		this.items = items;
	}

	#cancel(): void {
		if (this.#timer) clearTimeout(this.#timer);
		this.#timer = null;
		this.#controller?.abort();
		this.#controller = null;
		// Whatever is still in flight is now out of date.
		this.#round += 1;
	}

	#lookup(code: PlayerCode, options: SearchOptions): Promise<SearchResult> {
		if (!this.#code) throw new Error('No code lookup');
		return this.#code.lookup(code, options);
	}

	async #run(request: Request): Promise<void> {
		this.#timer = null;
		const round = this.#round;
		const controller = new AbortController();
		this.#controller = controller;
		this.status = this.items.length > 0 ? this.status : 'loading';
		let result;
		try {
			const options = { signal: controller.signal };
			result =
				request.kind === 'name'
					? await this.#search(request.text, options)
					: await this.#lookup(request.code, options);
		} catch {
			if (round === this.#round) {
				this.#controller = null;
				this.#settle('error', this.#messages.generic, []);
			}
			return;
		}
		if (round !== this.#round || controller.signal.aborted) return;
		this.#controller = null;

		if (result.ok) {
			if (result.items.length > 0) this.#settle('results', '', result.items);
			else {
				const empty = request.kind === 'code' ? (this.#code?.notFound ?? '') : this.#messages.empty;
				this.#settle('empty', empty, []);
			}
			return;
		}
		switch (result.kind) {
			case 'throttled': {
				const seconds = waitSeconds(result.retryAfter);
				const message = `${this.#messages.throttled} ${waitText(seconds)}.`;
				const wait = seconds * 1000;
				this.#blockedUntil = this.#now() + wait;
				this.#blockedMessage = message;
				this.#settle('throttled', message, []);
				// Once the wait is over, search again for whatever is typed then.
				if (this.#retryTimer) clearTimeout(this.#retryTimer);
				this.#retryTimer = setTimeout(() => {
					this.#retryTimer = null;
					this.#blockedUntil = 0;
					if (this.status === 'throttled') this.query(this.#text);
				}, wait);
				return;
			}
			case 'signed-out':
				this.#settle('error', this.#messages.signedOut, []);
				return;
			case 'offline':
				this.#settle('error', this.#messages.offline, []);
				return;
			case 'invalid':
				this.#settle('error', this.#messages.invalid, []);
				return;
			default:
				this.#settle('error', this.#messages.generic, []);
		}
	}
}
