import { untrack } from 'svelte';
import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import type { Match, MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { MatchCache, matchCache } from './cache.svelte.js';
import type { ListStatus } from './list-view.svelte.js';
import { listMyMatches } from './services.js';

/** The codes once each, in their first order. */
function unique(codes: MatchCode[]): MatchCode[] {
	return codes.filter((code, index) => codes.indexOf(code) === index);
}

/** Oldest first: by the day it was played, then by when it was recorded. */
function oldestFirst(a: Match, b: Match): number {
	return a.playedOn.localeCompare(b.playedOn) || a.createdAt.localeCompare(b.createdAt);
}

/** The largest page the list gives, so a full read needs few requests. */
const PAGE = 100;

/**
 * The most pages a full read asks for. The loop trusts the list's `count`, so a wrong count must
 * not keep it asking forever. 1,000 matches is far more than any player has waiting.
 */
const MAX_PAGES = 10;

/** Read a paged list to its end, or to the page cap. */
async function readAll<T>(
	read: (offset: number, limit: number) => Promise<{ items: T[]; count: number }>
): Promise<T[]> {
	const all: T[] = [];
	for (let pages = 0; pages < MAX_PAGES; pages++) {
		const page = await read(all.length, PAGE);
		all.push(...page.items);
		if (page.items.length === 0 || all.length >= page.count) break;
	}
	return all;
}

/**
 * The matches that need the signed-in player, oldest first: the backend's
 * `GET me/matches?show=needs-you`, the matches whose `viewer_state` is `needs-you` (backend
 * ADR 0100). The Matches "Needs you" pill, the bell's badge and the Notifications "Needs you" row
 * all read this one list, so their numbers agree, and each row's tag is a Needs you tag. The list
 * is short by nature, so `load()` reads it in full, page by page.
 *
 * An organizer member's holds on matches they did not play are not in it: they are not the
 * member's own matches. They are in "Held matches" on Organize (`listOrganizerHolds`). Nor is a held
 * Event match they played in, unless it is from a trial: they can't vouch for it, so it is On hold,
 * or Disputed.
 *
 * A finished read puts its matches in the cache, unless a newer one replaced it. `matches` reads
 * them back from it, keeping those whose `viewerState` is still `needs-you`. A confirm or vouch on
 * a match page caches the match the API answers with, so the match leaves the list at once. When
 * the signed-in player changes, the cache empties and so does the list.
 */
export class NeedsYouView {
	status = $state<ListStatus>('loading');
	/** Why the last load failed (see `MatchListView.errorKind`). Null otherwise. */
	errorKind = $state<AppErrorKind | null>(null);
	/** The last load's failure, so a caller that needs it can throw it again. */
	error: unknown = null;
	/** When the last read was sent, in ms. Null while the list was never read. */
	readAt: number | null = null;

	// Codes from the backend's list, newest first.
	#codes = $state.raw<MatchCode[]>([]);
	#pending: Promise<void> | null = null;
	/** The read on its way is a `readAgain()` that no `load()` joined. */
	#quiet = false;
	#run = 0;
	/** Goes up with every `reset()`: each account's list is its own. */
	#owner = 0;
	#cache: MatchCache;

	constructor(cache: MatchCache = matchCache) {
		this.#cache = cache;
	}

	get offline(): boolean {
		return this.errorKind === 'network';
	}

	/** The matches that need the player now, oldest first. */
	get matches(): Match[] {
		const cache = this.#cache;
		return this.#codes
			.map((code) => cache.get(code))
			.filter((match): match is Match => match !== undefined && match.viewerState === 'needs-you')
			.sort(oldestFirst);
	}

	/** How many matches need the player now. */
	get count(): number {
		return this.matches.length;
	}

	/**
	 * Read the list again. A load already in flight is shared, so the bell's badge and the
	 * Matches filter ask once between them. When `refresh()` replaced it, it ends with the newer
	 * read, so the list is current for every caller. It never throws: read `status` and `error`.
	 */
	load(): Promise<void> {
		this.#quiet = false;
		this.status = 'loading';
		return this.#share();
	}

	/**
	 * Read the list again in the background, such as when the app comes back to the front. What the
	 * player sees stays as it is until the answer comes, and when the read fails. Nothing while the
	 * list was never read: the account may have no player.
	 */
	async readAgain(): Promise<void> {
		if (this.readAt === null) return;
		if (!this.#pending) this.#quiet = true;
		await this.#share();
	}

	#share(): Promise<void> {
		if (!this.#pending) {
			const owner = this.#owner;
			const pending: Promise<void> = this.#read().then(() => {
				if (this.#pending === pending) this.#pending = null;
				// Never the read of the next account, after a `reset()`.
				else if (owner === this.#owner && this.#pending) return this.#pending;
			});
			this.#pending = pending;
			return pending;
		}
		return this.#pending;
	}

	/**
	 * Read the list again and give it, for a caller that shows it. Throws when the read failed.
	 * Empty when the account changed meanwhile: the list is then the next account's.
	 */
	async read(): Promise<Match[]> {
		const owner = this.#owner;
		await this.load();
		if (owner !== this.#owner) return [];
		if (this.status === 'error') throw this.error;
		return this.matches;
	}

	/**
	 * Read the list again because a match changed outside it, such as an Event's match its
	 * organizer corrected. A read already on its way may be from before the change, so its answer
	 * is dropped, and whoever waits for it waits for this one. Nothing while the list was never read:
	 * the account may have no player.
	 */
	async refresh(): Promise<void> {
		if (!this.#pending && this.status === 'loading') return;
		this.#pending = null;
		await this.load();
	}

	async #read(): Promise<void> {
		const run = ++this.#run;
		const sentBy = session.email;
		// This read's own cache. It goes into the shared one below, once it is sure that no newer
		// read replaced this one: an older answer would undo what a change put there.
		const cache = new MatchCache(() => 'this read');
		// What the player does while this is out, such as a confirm, is newer than the answer.
		const before = untrack(() => this.#cache.copies());
		this.readAt = Date.now();
		try {
			const listed = await readAll((offset, limit) =>
				listMyMatches(['needs-you'], offset, { limit, cache })
			);
			if (run !== this.#run) return;
			// A read that lands after the account changed is not the new account's to cache.
			if (session.email === sentBy) {
				for (const { code } of listed) {
					const match = cache.get(code);
					if (match && this.#cache.get(code) === before.get(code)) this.#cache.remember(match);
				}
			}
			this.#codes = unique(listed.map((match) => match.code));
			this.errorKind = null;
			this.error = null;
			this.status = 'ready';
		} catch (error) {
			if (run !== this.#run || this.#quiet) return;
			this.error = error;
			this.errorKind = isAppError(error) ? error.kind : 'server';
			this.status = 'error';
		}
	}

	/** Forget the list, for a sign out or an account switch. A load in flight is dropped. */
	reset(): void {
		this.#run++;
		this.#owner++;
		this.#pending = null;
		this.#codes = [];
		this.readAt = null;
		this.errorKind = null;
		this.error = null;
		this.status = 'loading';
	}
}

/** The app-wide list, on the app-wide cache. */
export const needsYou = new NeedsYouView();
