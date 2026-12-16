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

/** `list_event_matches`: every match of the Event, newest first. Undefined for a 404. */
export function listEventMatches(
	store: MockStore,
	email: string,
	code: string,
	limit: number,
	offset: number
): { items: MockMatch[]; count: number } | undefined {
	const event = managedEvent(store, email, code);
	if (!event) return undefined;
	const all = store.state.matches.filter((m) => m.event?.code === event.code).sort(newestFirst);
	return { items: all.slice(offset, offset + limit), count: all.length };
}
/** A match as `list_event_matches` sends it: `matchOut` plus the file that recorded it. */
export function eventMatchOut(
	store: MockStore,
	match: MockMatch,
	viewerEmail: string
): Schemas['EventMatchOut'] {
	return { ...store.matchOut(match, viewerEmail), results_file: match.resultsFile ?? null };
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
	const lastDay = new Date(`${event.endDate}T00:00:00Z`);
	lastDay.setUTCDate(lastDay.getUTCDate() + ORGANIZER_CHANGE_WINDOW_DAYS);
	const today = new Date().toISOString().slice(0, 10);
	return today > lastDay.toISOString().slice(0, 10) ? 'change_window_closed' : null;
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
		// It stays as it was recorded: a player's own report gets no Event.
		repeated.status = 'confirmed';
		repeated.confirmedBy = email;
		const players = [...repeated.teamA, ...repeated.teamB];
		store.notifyPlayers(players, 'match_recorded', repeated.code);
		return { ok: true, match: repeated, created: false };
	}

	const match: MockMatch = {
		...checked.fields,
		...eventPlace(event),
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
		...(old.event ? { event: { ...old.event } } : {}),
		...(old.club ? { club: { ...old.club } } : {})
	};
	store.state.matches.push(match);
	if (status === 'confirmed') store.notifyPlayers(sent, 'match_recorded', match.code);
	const leftOut = before.filter((c) => !sent.includes(c));
	store.notifyPlayers(leftOut, 'match_voided', old.code);
	return { ok: true, match, created: true };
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
	// A void that settles the players' dispute is final: it can't be disputed.
	if (match.status !== 'disputed') match.organizerVoidedAt = new Date().toISOString();
	voidStored(match);
	store.notifyPlayers([...match.teamA, ...match.teamB], 'match_voided', match.code);
	return { ok: true, match, created: false };
}
