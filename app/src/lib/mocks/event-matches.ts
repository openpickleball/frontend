import type { components } from '../api/generated/open';
import { buildCode } from '../domain/codes';
import { earliestPlayedOn } from '../domain/scores';
import { counterCode } from './codes';
import { eventPlace, managedEvent, type MockEvent } from './events';
import {
	checkMatch,
	earliestCorrection,
	nextSeq,
	normalizePlayer,
	newestFirst,
	playsInVersions,
	repeatedMatch,
	unknownPlayers,
	versionsOf,
	voidStored
} from './match-rules';
import { confirmRepeated } from './match-workflow';
import { fileMatches, findResultsFile } from './results-files';
import type { FieldIssue, MockMatch, MockStore } from './store';

type Schemas = components['schemas'];
type MatchCreateIn = Schemas['MatchCreateIn'];

/**
 * An organizer's changes to an Event's matches (backend `apps/matches/api.py`, ADR 0126 and
 * 0130): the list, add, correct and void, and who may change a match. They take the shared store,
 * as `events.ts` does, and use the match rules in `match-rules.ts`. The store keeps the helpers
 * these share with a player's matches and the void disputes (`notify`, `matchOut`, `steppedUp`,
 * `isActivePlayer`, `visibleCode`). The handlers are in `handlers/events.ts`.
 */

/** Why `organizer_change_refusal` refuses a change of an Event's matches. */
export type OrganizerRefusal = 'not_found' | 'organizer_trial' | 'change_window_closed';

/**
 * An organizer's change of an Event's match. `created` is false when an add confirmed a pending
 * match it repeats. `existing` is null when the account may not know the other match.
 */
export type OrganizerChangeResult =
	| { ok: true; match: MockMatch; created: boolean }
	| { ok: false; kind: 'reauthenticate' | 'conflict' | OrganizerRefusal }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] }
	| { ok: false; kind: 'duplicate'; existing: string | null };

/** How many days after an Event ends its organizer may change its matches. */
const ORGANIZER_CHANGE_WINDOW_DAYS = 30;

/** What `list_event_matches` may be narrowed by. No status lists every one. */
export type EventMatchFilters = {
	statuses: readonly MockMatch['status'][];
	resultsFile: string | null;
};

/**
 * `list_event_matches`: the Event's matches, newest first, or one results file's in the order of the
 * file. Undefined for a 404, and `unknown_file` for a file that isn't one of the Event's.
 */
export function listEventMatches(
	store: MockStore,
	email: string,
	code: string,
	limit: number,
	offset: number,
	{ statuses, resultsFile }: EventMatchFilters = { statuses: [], resultsFile: null }
): { items: MockMatch[]; count: number } | 'unknown_file' | undefined {
	const event = managedEvent(store, email, code);
	if (!event) return undefined;
	let all: MockMatch[];
	if (resultsFile === null) {
		all = store.state.matches.filter((m) => m.event?.code === event.code).sort(newestFirst);
	} else {
		const file = findResultsFile(store, resultsFile);
		if (file?.event !== event.code) return 'unknown_file';
		all = fileMatches(store, file);
	}
	if (statuses.length > 0) all = all.filter((m) => statuses.includes(m.status));
	return { items: all.slice(offset, offset + limit), count: all.length };
}
/** A match as `list_event_matches` sends it: `matchOut`, the file that recorded it and its label. */
export function eventMatchOut(
	store: MockStore,
	match: MockMatch,
	viewerEmail: string
): Schemas['EventMatchOut'] {
	return {
		...store.matchOut(match, viewerEmail),
		results_file: match.resultsFile ?? null,
		event_label: match.eventLabel ?? ''
	};
}
/**
 * `organizer_change_refusal`: who may not change the Event's matches (404), then the trial of
 * the organizer or of the match, then the 30 days (UTC). A match with a dispute, open or
 * settled, is a 404 for a member who plays in a version of it or is among `newPlayers`.
 */
export function organizerRefusal(
	store: MockStore,
	email: string,
	event: MockEvent | undefined,
	match?: MockMatch,
	newPlayers: readonly string[] = []
): OrganizerRefusal | null {
	if (!event || !managedEvent(store, email, event.code)) return 'not_found';
	if (match) {
		const own = store.playerOfAccount(email)?.code;
		const plays =
			playsInVersions(store, email, match) || (own !== undefined && newPlayers.includes(own));
		const disputed =
			match.status === 'disputed' || versionsOf(store, match).some((v) => v.settledDispute);
		if (plays && disputed) return 'not_found';
	}
	const membership = store
		.accountByEmail(email)
		?.organizers?.find((m) => m.organizer === event.organizer);
	if (match?.trial || membership?.in_trial) return 'organizer_trial';
	return changeWindowClosed(event) ? 'change_window_closed' : null;
}

/** `change_window_closed`: more than 30 days (UTC) after the Event's end date. */
export function changeWindowClosed(event: MockEvent): boolean {
	const lastDay = new Date(`${event.endDate}T00:00:00Z`);
	lastDay.setUTCDate(lastDay.getUTCDate() + ORGANIZER_CHANGE_WINDOW_DAYS);
	const today = new Date().toISOString().slice(0, 10);
	return today > lastDay.toISOString().slice(0, 10);
}

/** `create_event_match`, after the body passed schema validation. */
export function addEventMatch(
	store: MockStore,
	email: string,
	code: string,
	body: MatchCreateIn
): OrganizerChangeResult {
	if (!store.steppedUp()) return { ok: false, kind: 'reauthenticate' };
	const event = managedEvent(store, email, code);
	const refused = organizerRefusal(store, email, event);
	if (!event || refused) return { ok: false, kind: refused ?? 'not_found' };
	const unknown = unknownPlayers(store, body, store.isActivePlayer);
	if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
	const checked = checkMatch(body, earliestPlayedOn(), undefined, event);
	if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };

	const repeated = repeatedMatch(store, checked.fields);
	if (repeated) {
		if (repeated.status === 'confirmed' && repeated.confirmedBy === email) {
			return { ok: true, match: repeated, created: false };
		}
		const ownDispute =
			playsInVersions(store, email, repeated) &&
			versionsOf(store, repeated).some((v) => v.settledDispute);
		if (repeated.status !== 'pending' || repeated.trial || ownDispute) {
			return { ok: false, kind: 'duplicate', existing: store.visibleCode(email, repeated) };
		}
		repeated.confirmedBy = email;
		confirmRepeated(store, repeated);
		return { ok: true, match: repeated, created: false };
	}

	const match: MockMatch = {
		...checked.fields,
		...eventPlace(store, event),
		code: buildCode('match', counterCode(store.nextCounter(), 11, 'EVT')),
		status: 'confirmed',
		submittedBy: email,
		seq: nextSeq(store),
		createdAt: new Date().toISOString(),
		decisions: []
	};
	store.state.matches.push(match);
	event.hasMatches = true;
	store.notifyPlayers([...match.teamA, ...match.teamB], 'match_recorded', match.code);
	return { ok: true, match, created: true };
}
/**
 * `correct_event_match`, after the body passed schema validation. The match may keep its own
 * inactive players. The correction stays pending when the match was, else it is confirmed.
 * Nothing changes on a refusal.
 */
export function correctEventMatch(
	store: MockStore,
	email: string,
	code: string | null,
	body: MatchCreateIn
): OrganizerChangeResult {
	if (!store.steppedUp()) return { ok: false, kind: 'reauthenticate' };
	const old = code === null ? undefined : store.matchByCode(code);
	const event = store.state.events.find((e) => e.code === old?.event?.code);
	const refused = organizerRefusal(store, email, event, old);
	if (!old || !event || refused) return { ok: false, kind: refused ?? 'not_found' };
	if (old.status === 'voided') return { ok: false, kind: 'conflict' };
	const before = [...old.teamA, ...old.teamB];
	const unknown = unknownPlayers(store, body, (c) => store.isActivePlayer(c) || before.includes(c));
	if (unknown.length > 0) return { ok: false, kind: 'validation', issues: unknown };
	const sent = [...body.team_a, ...body.team_b].map((raw) => normalizePlayer(raw) as string);
	const joins = organizerRefusal(store, email, event, old, sent);
	if (joins) return { ok: false, kind: joins };
	const checked = checkMatch(body, earliestCorrection(store, old, body.played_on), old, event);
	if (!checked.ok) return { ok: false, kind: 'validation', issues: checked.issues };
	const repeated = repeatedMatch(store, checked.fields, old);
	if (repeated) {
		return { ok: false, kind: 'duplicate', existing: store.visibleCode(email, repeated) };
	}

	const status = old.status === 'pending' ? 'pending' : 'confirmed';
	voidStored(old);
	const match: MockMatch = {
		...checked.fields,
		code: buildCode('match', counterCode(store.nextCounter(), 11, 'EVF')),
		status,
		submittedBy: email,
		seq: nextSeq(store),
		createdAt: new Date().toISOString(),
		decisions: [],
		corrects: old.code,
		...(old.eventLabel ? { eventLabel: old.eventLabel } : {}),
		...(old.event ? { event: { ...old.event } } : {}),
		...(old.club ? { club: { ...old.club } } : {})
	};
	store.state.matches.push(match);
	if (status === 'confirmed') store.notifyPlayers(sent, 'match_recorded', match.code);
	const leftOut = before.filter((c) => !sent.includes(c));
	store.notifyPlayers(leftOut, 'match_voided', old.code);
	return { ok: true, match, created: true };
}
/** An organizer's void. One that settles the players' dispute is final: it can't be disputed. */
export function voidAsOrganizer(match: MockMatch): void {
	if (match.status !== 'disputed') match.organizerVoidedAt = new Date().toISOString();
	voidStored(match);
}
/** `void_event_match`, after the reason passed schema validation. */
export function voidEventMatch(
	store: MockStore,
	email: string,
	code: string | null
): OrganizerChangeResult {
	if (!store.steppedUp()) return { ok: false, kind: 'reauthenticate' };
	const match = code === null ? undefined : store.matchByCode(code);
	const event = store.state.events.find((e) => e.code === match?.event?.code);
	const refused = organizerRefusal(store, email, event, match);
	if (!match || refused) return { ok: false, kind: refused ?? 'not_found' };
	if (match.status === 'voided') return { ok: false, kind: 'conflict' };
	voidAsOrganizer(match);
	store.notifyPlayers([...match.teamA, ...match.teamB], 'match_voided', match.code);
	return { ok: true, match, created: false };
}
