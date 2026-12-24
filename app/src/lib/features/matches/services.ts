import {
	api as appApi,
	isAppError,
	unwrap,
	type ApiOption,
	type OpenComponents
} from '#lib/api/index.js';
import {
	toHoldPage,
	toMatch,
	toMatchPage,
	type Hold,
	type HoldPage,
	type Match,
	type MatchCode,
	type MatchFormat,
	type MatchPage,
	type PlayerCode
} from '#lib/domain/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import type { ReadOptions } from '#lib/features/players/index.js';
import { matchCache, type MatchCache } from './cache.svelte.js';

/** A state of a match the player played in, as `list_my_matches`'s `show` filter names it. */
export type MyMatchState = OpenComponents['schemas']['MyMatchState'];

/**
 * Starts watching the account now and gives a function that runs `apply` only while it is still
 * the same account. Call it before the request, and use the result when the answer lands, so a
 * late answer after an account switch never reaches the next account's cache.
 */
function whileSameAccount(): (apply: () => void) => void {
	const sentBy = session.email;
	return (apply) => {
		if (session.email === sentBy) apply();
	};
}

/** Matches per page. The API's own maximum is larger, and 20 matches the mockups. */
export const PAGE_SIZE = 20;

/**
 * One page of the player's matches, newest first. The owner sees every status. Every match on the
 * page goes into the cache, unless another account signed in while it was on its way. So pass only
 * the signed-in player's own code: for another player each match carries that player's
 * `ratingChange`, which the cache would show as your own (`listPlayerMatches` never caches).
 * `offset` is how many matches to skip.
 */
export async function listMatches(
	player: PlayerCode,
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<MatchPage> {
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.GET('/api/v1/players/{code}/matches', {
			params: { path: { code: player }, query: { limit, offset } }
		})
	);
	const page = toMatchPage(dto);
	remember(() => cache.rememberAll(page.items));
	return page;
}

/**
 * One page of any player's matches, newest first, for their profile, with the code as typed:
 * the backend decides what it accepts. The player sees every status, anyone else confirmed
 * matches only (backend ADR 0097: no setting hides them). With `viewAs`, the player's own matches
 * as anyone else sees them. Each match's `ratingChange` is the listed player's, never the viewer's
 * (backend ADR 0156). `null` on a 404, which the backend sends alike for an unknown code and
 * an inactive account, so a 404 never says which. Throws an `AppError` for anything else. The
 * matches stay out of the cache: it holds the signed-in player's own matches.
 */
export async function listPlayerMatches(
	code: string,
	offset = 0,
	{ limit = PAGE_SIZE, api = appApi, viewAs }: { limit?: number } & ReadOptions = {}
): Promise<MatchPage | null> {
	try {
		const dto = await unwrap(
			api.open.GET('/api/v1/players/{code}/matches', {
				params: { path: { code }, query: { limit, offset, view_as: viewAs } }
			})
		);
		return toMatchPage(dto);
	} catch (error) {
		if (isAppError(error) && error.status === 404) return null;
		throw error;
	}
}

/**
 * One page of the matches the signed-in player played in that are in any of `states`, newest first
 * (`GET me/matches`, backend#407). `show` is sent once per state, and the backend lists a match in
 * several of them once. Every match on the page goes into the cache, unless another account signed
 * in meanwhile. `offset` is how many matches to skip. Throws an `AppError` when the list fails.
 */
export async function listMyMatches(
	states: readonly MyMatchState[],
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi,
		format = null
	}: { limit?: number; cache?: MatchCache; format?: MatchFormat | null } & ApiOption = {}
): Promise<MatchPage> {
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.GET('/api/v1/me/matches', {
			// No format is All: nothing is sent.
			params: { query: { show: [...states], ...(format ? { format } : {}), limit, offset } }
		})
	);
	const page = toMatchPage(dto);
	remember(() => cache.rememberAll(page.items));
	return page;
}

/**
 * One page of the voided matches the signed-in player played in whose void is disputed, newest
 * first, whoever disputed it (`GET me/matches/void-disputes`, backend ADR 0131). A match leaves the
 * list once the dispute is withdrawn, settled or ends. Every match on the page goes into the cache,
 * unless another account signed in while it was on its way. A backend from before this list answers
 * 404, which is an empty page: the list itself never answers 404.
 */
export async function listMyVoidDisputes(
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<MatchPage> {
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	try {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/matches/void-disputes', { params: { query: { limit, offset } } })
		);
		const page = toMatchPage(dto);
		remember(() => cache.rememberAll(page.items));
		return page;
	} catch (error) {
		if (isAppError(error) && error.status === 404) return { items: [], count: 0 };
		throw error;
	}
}

/**
 * One page of the held matches the signed-in account may vouch for, newest first: matches with no
 * event they played in, and matches of an event run by an organizer they are a member of. A match
 * leaves the list once its hold ends. Every match and hold on the page goes into the cache, unless
 * another account signed in meanwhile. The first page, when it holds the whole list, also tells the
 * cache which holds ended.
 */
export async function listMyHolds(
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<HoldPage> {
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.GET('/api/v1/me/matches/holds', { params: { query: { limit, offset } } })
	);
	const page = toHoldPage(dto);
	remember(() =>
		cache.rememberHolds(page.items, {
			complete: offset === 0 && page.items.length >= page.count
		})
	);
	return page;
}

/** The largest page the holds list gives, so a full read needs few requests. */
const HOLDS_PAGE = 100;

/**
 * The most pages a full read asks for. The loop trusts the list's `count`, so a wrong count must not
 * keep it asking forever. 1,000 holds is far more than any player or organizer has.
 */
const HOLDS_MAX_PAGES = 10;

/**
 * Whether a match is held, from the holds list. `MatchOut` has no hold field, so this is the only
 * way to tell. Resolves to the hold, or null when the list doesn't have the match (it is not held,
 * or the account may not vouch for it). Reads the list page by page until it finds the match, and
 * puts what it learns in the cache, unless another account signed in meanwhile. Reads at most 10
 * pages of 100. Throws an `AppError` when a page fails.
 */
export async function findHold(
	code: MatchCode,
	options: { cache?: MatchCache } & ApiOption = {}
): Promise<Hold | null> {
	return (await searchHolds(code, options)) ?? null;
}

/** As `findHold`, but undefined when the list goes on past the last page it reads. */
async function searchHolds(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption
): Promise<Hold | null | undefined> {
	// A page that lands after the account changed says nothing about the new account's holds.
	const remember = whileSameAccount();
	for (let pages = 0; pages < HOLDS_MAX_PAGES; pages++) {
		const offset = pages * HOLDS_PAGE;
		const page = await listMyHolds(offset, { limit: HOLDS_PAGE, cache, api });
		const found = page.items.find((hold) => hold.match.code === code);
		if (found) return found;
		if (page.items.length === 0 || offset + page.items.length >= page.count) {
			remember(() => cache.endHold(code));
			return null;
		}
	}
	// Past the cap. The match may still be held further on, so the cache keeps what it knew.
	return undefined;
}

/**
 * Where a match stands once its dispute is settled as confirmed, or once it replaced the disputed
 * one: it counts, it is on hold and so doesn't count yet, or the app couldn't find out.
 */
export type SettledStanding = 'counts' | 'held' | 'unknown';

/**
 * Whether a match a member just settled counts. The settle's answer doesn't say that a match is
 * held, so this reads the holds list (`searchHolds`), which has every held match the member may
 * settle. Call it after the settle. Never throws: a read that fails, or that stops before the end of
 * the list, is `unknown`.
 */
export async function standingAfterSettle(
	code: MatchCode,
	options: { cache?: MatchCache } & ApiOption = {}
): Promise<SettledStanding> {
	try {
		const hold = await searchHolds(code, options);
		if (hold === undefined) return 'unknown';
		return hold ? 'held' : 'counts';
	} catch {
		return 'unknown';
	}
}

/**
 * Whether the app may read the organizer's lists, its disputes, disputed voids and held matches: the
 * account is an organizer member, and two-factor is not known to be off. Without two-factor the
 * backend leaves the organizer's matches out and refuses to settle, so the app asks nothing then
 * (backend ADR 0043). Display only: the backend decides what the lists hold.
 */
export function mayListOrganizerDisputes(): boolean {
	return session.isOrganizer && session.mfaEnrolled !== false;
}

/**
 * One page of the disputed matches of the account's organizers' Events that it may settle,
 * newest first (`GET me/matches/organizer-disputes`). The backend leaves out the matches the
 * account's player plays in. A match leaves the list once its dispute is settled or ends. Every
 * match on the page goes into the cache, unless another account signed in while the page was on
 * its way. Gives an empty page, and asks nothing, when
 * `mayListOrganizerDisputes` says no.
 */
export async function listOrganizerDisputes(
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<MatchPage> {
	if (!mayListOrganizerDisputes()) return { items: [], count: 0 };
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.GET('/api/v1/me/matches/organizer-disputes', {
			params: { query: { limit, offset } }
		})
	);
	const page = toMatchPage(dto);
	remember(() => cache.rememberAll(page.items));
	return page;
}

/**
 * A match from the organizer disputes list, or null when the list doesn't have it (the account
 * may not settle it, or it is not disputed). `GET matches/{code}` gives players only, and a
 * member who plays in a match can't settle it, so this is how the app reads a match to settle.
 * Reads at most 10 pages of 100, like `findHold`. Throws an `AppError` when a page fails.
 */
export async function findOrganizerDispute(
	code: MatchCode,
	options: { cache?: MatchCache } & ApiOption = {}
): Promise<Match | null> {
	return findInOrganizerList(listOrganizerDisputes, code, options);
}

/** The match with this code in one of the organizer's lists, or null once the list ends. */
async function findInOrganizerList(
	list: typeof listOrganizerDisputes,
	code: MatchCode,
	options: { cache?: MatchCache } & ApiOption
): Promise<Match | null> {
	if (!mayListOrganizerDisputes()) return null;
	for (let pages = 0; pages < HOLDS_MAX_PAGES; pages++) {
		const offset = pages * HOLDS_PAGE;
		const page = await list(offset, { limit: HOLDS_PAGE, ...options });
		const found = page.items.find((match) => match.code === code);
		if (found) return found;
		if (page.items.length === 0 || offset + page.items.length >= page.count) return null;
	}
	return null;
}

/**
 * One page of the voided matches whose void is disputed and that the signed-in account may settle,
 * newest first (`GET me/matches/organizer-void-disputes`, backend ADR 0131): those its organizer
 * voided itself, except where the account's own player plays in the match. As for
 * `listOrganizerDisputes`, an account that may not settle is not asked about and has none. A
 * backend from before this list answers 404, which is an empty page.
 */
export async function listOrganizerVoidDisputes(
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<MatchPage> {
	if (!mayListOrganizerDisputes()) return { items: [], count: 0 };
	// A page that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	try {
		const dto = await unwrap(
			api.open.GET('/api/v1/me/matches/organizer-void-disputes', {
				params: { query: { limit, offset } }
			})
		);
		const page = toMatchPage(dto);
		remember(() => cache.rememberAll(page.items));
		return page;
	} catch (error) {
		if (isAppError(error) && error.status === 404) return { items: [], count: 0 };
		throw error;
	}
}

/**
 * The voided match with a disputed void, if the account may settle it, or null. A member who did
 * not play reads it only here, as `findOrganizerDispute` says. Throws when the read fails.
 */
export async function findOrganizerVoidDispute(
	code: MatchCode,
	options: { cache?: MatchCache } & ApiOption = {}
): Promise<Match | null> {
	return findInOrganizerList(listOrganizerVoidDisputes, code, options);
}

/**
 * One page of the held Event matches the account may vouch for as a member of the organizer, newest
 * first: those on the holds list its player did not play in. The others on it are the matches they
 * may vouch for as a player, which are in their Matches. The backend has one list for both, so this
 * reads that list in full (at most 10 pages of 100) and pages what is left, and `count` covers only
 * that. The matches and their holds go into the cache (`holdOf`). Gives an empty page when another
 * account signs in meanwhile, and, asking nothing, when `mayListOrganizerDisputes` says no. Throws
 * an `AppError` when a page fails.
 */
export async function listOrganizerHolds(
	offset = 0,
	{
		limit = PAGE_SIZE,
		cache = matchCache,
		api = appApi
	}: { limit?: number; cache?: MatchCache } & ApiOption = {}
): Promise<MatchPage> {
	const none: MatchPage = { items: [], count: 0 };
	if (!mayListOrganizerDisputes()) return none;
	const sentBy = session.email;
	// By code, so a match that moved to the next page during the read is listed once.
	const kept = new Map<MatchCode, Match>();
	for (let pages = 0; pages < HOLDS_MAX_PAGES; pages++) {
		const from = pages * HOLDS_PAGE;
		const page = await listMyHolds(from, { limit: HOLDS_PAGE, cache, api });
		if (session.email !== sentBy) return none;
		for (const { match } of page.items) {
			if (match.event && !match.viewerSide) kept.set(match.code, match);
		}
		if (page.items.length === 0 || from + page.items.length >= page.count) break;
	}
	return { items: [...kept.values()].slice(offset, offset + limit), count: kept.size };
}

/** How an organizer settles a dispute without changing the score. */
export type DisputeOutcome = 'confirmed' | 'voided';

/**
 * Settle a dispute on an Event match as its organizer: confirm it (it counts, unless it is held) or void it
 * (`POST matches/{code}/resolve-dispute`). `reason` is kept in the match's record, which can't be
 * erased. Resolves to the match as the API now has it, and remembers it. Throws an `AppError`: a
 * 409 `conflict` when the match is no longer disputed, a 404 `not_found` for anyone the backend
 * doesn't let settle it (it reads the memberships again first, as a removed member then loses the
 * area), a 403 `mfa_required` without two-factor, and a 422 for a blank reason.
 */
export async function resolveDispute(
	code: MatchCode,
	outcome: DisputeOutcome,
	reason: string,
	options: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	const { cache = matchCache, api = appApi } = options;
	// An answer that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	try {
		const dto = await unwrap(
			api.open.POST('/api/v1/matches/{code}/resolve-dispute', {
				params: { path: { code } },
				body: { outcome, reason }
			})
		);
		const match = toMatch(dto);
		remember(() => cache.remember(match));
		return match;
	} catch (error) {
		if (isAppError(error) && error.status === 404) await loadAccountState({ api });
		throw error;
	}
}

/** How a void's dispute is settled without a new result: the void stays, or the match comes back. */
export type VoidDisputeOutcome = 'upheld' | 'restored';

/**
 * Settle the dispute of an organizer's void as a member of that organizer
 * (`POST matches/{code}/void-dispute/resolve`, backend ADR 0131): keep the void, or restore the
 * match. `reason` is kept in the match's record, which can't be erased. Resolves to the match as
 * the API answers: the voided one for `upheld`, and a new confirmed one with a new code for
 * `restored`. The settled match leaves the cache, since a member who did not play can't read it any
 * more, and the new one is kept under its own code. Neither happens when another account signed in
 * meanwhile.
 *
 * Throws an `AppError`. The dispute stays open after a refused restore: 422 with the recorded
 * match's fields under `match`, 409 `duplicate_match` for a copy of it, and 404 without the consent
 * of a Club the match names. A 404 also means the account may not settle it (the memberships are
 * read again first), and a 409 `conflict` that no dispute of the void is open.
 */
export async function resolveVoidDispute(
	code: MatchCode,
	outcome: VoidDisputeOutcome,
	reason: string,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	// An answer that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	try {
		const dto = await unwrap(
			api.open.POST('/api/v1/matches/{code}/void-dispute/resolve', {
				params: { path: { code } },
				body: { outcome, reason }
			})
		);
		const match = toMatch(dto);
		remember(() => {
			cache.forget(code);
			if (match.code !== code) cache.remember(match);
		});
		return match;
	} catch (error) {
		if (isAppError(error) && error.status === 404) await loadAccountState({ api });
		throw error;
	}
}

/**
 * Read one match from the API and remember it. Only the match's players can read it. Anyone else,
 * and any unknown or malformed code, gets the same 404, so a `not_found` `AppError` means "not
 * yours or not there". Any other failure is an `AppError` too. It always asks the API, so it
 * gives the current state, for a first read and to refresh a cached copy. Pass
 * `remember: false` to keep it out of the cache, so the caller can drop a read that came too late.
 */
export async function getMatch(
	code: MatchCode,
	{
		cache = matchCache,
		remember = true,
		api = appApi
	}: { cache?: MatchCache; remember?: boolean } & ApiOption = {}
): Promise<Match> {
	const guard = whileSameAccount();
	const dto = await unwrap(api.open.GET('/api/v1/matches/{code}', { params: { path: { code } } }));
	const match = toMatch(dto);
	if (remember) guard(() => cache.remember(match));
	return match;
}

/**
 * Confirm a match the player played in. Confirming again is safe on the backend. Resolves to the
 * match as the API now has it (it is `confirmed` once both teams have), and remembers it. Throws
 * an `AppError`: a 409 `conflict` when the match was disputed or voided.
 */
export async function confirmMatch(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/confirm', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => cache.remember(match));
	return match;
}

/**
 * Dispute a match the player played in. It takes no reason, and the backend stores none. A player
 * disputes a match once: a repeat, also after they withdrew, changes nothing. Resolves to the
 * match as the API now has it (`disputed`, unless they had withdrawn).
 */
export async function disputeMatch(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/dispute', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => cache.remember(match));
	return match;
}

/**
 * Withdraw the player's own open dispute. Resolves to the match as the API now has it, and
 * remembers it: still `disputed` while another player's dispute is open, else back to
 * `confirmed` or `pending`, as it was before. The withdrawn dispute still counts as the player's
 * one dispute, so disputing again changes nothing. Throws an `AppError`: a 409 `conflict` when
 * the player has no open dispute on the match or it was voided, and a 404 `not_found` for a
 * match they did not play in.
 */
export async function withdrawDispute(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/withdraw-dispute', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => cache.remember(match));
	return match;
}

/**
 * Dispute the void the Event's organizer made of a match the player played in
 * (`POST matches/{code}/void-dispute`, backend ADR 0131). It takes no reason. The match stays
 * voided. A player disputes a void once: a repeat, also after they withdrew, changes nothing, so
 * read `voidDispute.mine` for whether a dispute of theirs is open. Resolves to the match as the API
 * now has it, and remembers it, unless another account signed in meanwhile. Throws an `AppError`: a
 * 409 `conflict` when this void can't be disputed (any more), and a 404 `not_found` for a match
 * they did not play in.
 */
export async function disputeVoid(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	// An answer that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/void-dispute', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => cache.remember(match));
	return match;
}

/**
 * Withdraw the player's own open dispute of a void. The match stays voided, another player's
 * dispute stays open, and the player can't dispute this void again. Resolves to the match as the
 * API now has it, and remembers it, unless another account signed in meanwhile. Throws an
 * `AppError`: a 409 `conflict` when they have no open dispute of it, and a 404 `not_found` for a
 * match they did not play in.
 */
export async function withdrawVoidDispute(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	// An answer that lands after the account changed is not the new account's to cache.
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/void-dispute/withdraw', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => cache.remember(match));
	return match;
}

/**
 * Seed the app-wide cache with a match the player just recorded. Pass the match as `POST matches/`
 * returned it. The backend records the submitter's team confirmation with the match (Decision Q4),
 * so the match detail shows where it stands, and says once that the player just recorded it. Call it after
 * `POST matches/` succeeds, before going to the match.
 */
export function rememberMatch(match: Match, cache: MatchCache = matchCache): void {
	cache.remember(match);
	cache.markRecorded(match.code);
}

/**
 * Vouch that a held match really happened: it is a separate match, not a repeat of the other one.
 * A vouch can't be undone. A player vouches for a match with no event they played in, and a
 * member of the event's organizer for an event match. The hold ends once each match of it is
 * vouched for. Resolves to the match as the API now has it, and remembers it. The answer doesn't
 * say whether the hold ended, so read the holds list (`findHold`) for that. Throws an `AppError`:
 * a 409 `conflict` when the match is voided or no longer held, and a 404 `not_found` for anyone
 * the backend doesn't let vouch.
 */
export async function vouchForMatch(
	code: MatchCode,
	{ cache = matchCache, api = appApi }: { cache?: MatchCache } & ApiOption = {}
): Promise<Match> {
	const remember = whileSameAccount();
	const dto = await unwrap(
		api.open.POST('/api/v1/matches/{code}/vouch', { params: { path: { code } } })
	);
	const match = toMatch(dto);
	remember(() => {
		cache.remember(match);
		cache.markVouched(code);
	});
	return match;
}

/**
 * Seed the app-wide cache with a correction the player just saved (backend#267). Pass the match
 * as `POST matches/{code}/correction` returned it, and the code of the match it replaced. The old
 * match is voided, so its cached copy says so and its page links to the correction. The
 * correction's page says once that the player just corrected it. Call it before going to the
 * correction.
 */
export function rememberCorrection(
	correction: Match,
	old: MatchCode,
	cache: MatchCache = matchCache
): void {
	cache.remember(correction);
	cache.markCorrected(correction.code, old);
}
