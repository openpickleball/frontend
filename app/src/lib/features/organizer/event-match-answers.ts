/**
 * What a change of an Event's match answered, for the page that opens next, in this visit only.
 * Kept in memory, never in browser storage, and dropped when the account leaves: it is not for
 * the next one.
 */
import type { EventMatch, Match, MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';

const matches = new Map<string, EventMatch>();
/**
 * Refusals by match code, for the memberships they were made under. A new read of the memberships
 * may allow what the last one didn't, so it starts with none.
 */
let refusals = new WeakMap<object, Map<string, string>>();

export function forgetAnswers(): void {
	matches.clear();
	refusals = new WeakMap();
}
session.onLeaveSignedIn(forgetAnswers);

/**
 * Keeps the match an add or a correction gave back, for its page, which the app is about to open.
 * No results file recorded it: the backend gives a correction none, whatever recorded the original.
 * The answer doesn't say its label, and its page shows none.
 */
export function keepMatch(match: Match): void {
	matches.set(match.code, { ...match, resultsFile: null, eventLabel: '' });
}

/** The kept match, once: after that, its page reads it from the API. */
export function takeMatch(code: string): EventMatch | null {
	const match = matches.get(code) ?? null;
	matches.delete(code);
	return match;
}

/** Keeps why the backend refused a change of this match, which it would refuse again. */
export function keepRefusal(code: MatchCode, why: string): void {
	const memberships = session.organizers;
	if (!memberships) return;
	const known = refusals.get(memberships) ?? new Map<string, string>();
	refusals.set(memberships, known.set(code, why));
}

export function refusalOf(code: string): string | null {
	const memberships = session.organizers;
	return (memberships && refusals.get(memberships)?.get(code)) ?? null;
}
