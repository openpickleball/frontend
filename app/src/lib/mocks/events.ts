import type { components } from '../api/generated/open';
import { clubAllows, clubGrantsOf, clubsOf, findClub } from './clubs';
import { CLUBS, EVENTS, type FixtureClub, type FixtureEvent } from './fixtures';
import { looseCode } from './codes';
import { hasMfa } from './mfa';
import { membershipOf, onHold } from './organizers';
import type { FieldIssue, MockStore } from './store';

type Schemas = components['schemas'];
type EventOut = Schemas['EventOut'];
type EventCreateIn = Schemas['EventCreateIn'];
type EventUpdateIn = Schemas['EventUpdateIn'];
type OrganizerClubGrantOut = Schemas['OrganizerClubGrantOut'];
type MatchEventOut = Schemas['MatchEventOut'];
type MatchClubOut = Schemas['MatchClubOut'];

/**
 * The Event and club rules of the mock (backend `apps/events/api.py` and `apps/clubs/api.py`):
 * the organizer's Events and the clubs that allow it. A club's own side is in `clubs.ts`. They take the shared store, as
 * `organizers.ts` does. An Event's matches are in `event-matches.ts` and the results upload in
 * `results-files.ts`. The handlers are in `handlers/events.ts`.
 */

/** An Event in the store: the fixture's shape, with its creation order for the tie-break. */
export type MockEvent = FixtureEvent & { seq: number };

/** How many days after an Event ends its organizer may change its matches. */
const ORGANIZER_CHANGE_WINDOW_DAYS = 30;

/** `change_window_closed`: more than 30 days (UTC) after the Event's end date. */
export function changeWindowClosed(event: MockEvent): boolean {
	const lastDay = new Date(`${event.endDate}T00:00:00Z`);
	lastDay.setUTCDate(lastDay.getUTCDate() + ORGANIZER_CHANGE_WINDOW_DAYS);
	const today = new Date().toISOString().slice(0, 10);
	return today > lastDay.toISOString().slice(0, 10);
}

/** A match's Club. Once a match or an Event names it, its admins can't rename it. */
function clubOut(clubs: readonly FixtureClub[], code: string): MatchClubOut {
	const club = clubs.find((c) => c.code === code);
	if (!club) throw new Error(`club ${code} is missing`);
	return { code: club.code, name: club.name };
}

/**
 * A fixture match's Event and Club, as `MatchOut` sends them. An Event brings its own Club, and
 * only its organizer's code: never the organizer's name.
 */
export function matchPlace(
	eventCode: string | undefined,
	clubCode: string | undefined
): { event?: MatchEventOut; club?: MatchClubOut } {
	if (eventCode) {
		const event = EVENTS.find((e) => e.code === eventCode);
		if (!event) throw new Error(`fixture event ${eventCode} is missing`);
		return placeIn(CLUBS, event);
	}
	return clubCode ? { club: clubOut(CLUBS, clubCode) } : {};
}

/** The Event a match is recorded under, and the Club that comes with it. */
export const eventPlace = (store: MockStore, event: FixtureEvent) => placeIn(clubsOf(store), event);

function placeIn(
	clubs: readonly FixtureClub[],
	event: FixtureEvent
): { event: MatchEventOut; club?: MatchClubOut } {
	return {
		event: { code: event.code, name: event.name, organizer: event.organizer },
		...(event.club ? { club: clubOut(clubs, event.club) } : {})
	};
}

/** Results of the Event operations. `forbidden` is the create's 403; change and delete use 404. */
export type EventResult =
	| { ok: true; event: MockEvent }
	| { ok: false; kind: 'forbidden' | 'not_found' | 'conflict' }
	| { ok: false; kind: 'validation'; issues: FieldIssue[] };

/** Django's `full_clean` of an Event, after the name is stripped: name, dates and club grant. */
function eventCleanIssues(store: MockStore, event: MockEvent): FieldIssue[] {
	const issues: FieldIssue[] = [];
	if (event.name === '') {
		issues.push({ field: 'body.name', code: 'blank', message: 'This field cannot be blank.' });
	} else if (event.name.length > 200) {
		issues.push({
			field: 'body.name',
			code: 'max_length',
			message: 'Ensure this value has at most 200 characters.'
		});
	}
	if (event.endDate < event.startDate) {
		issues.push({
			field: 'body.end_date',
			code: 'invalid',
			message: 'The end date cannot be before the start date.'
		});
	}
	if (event.club && !clubAllows(store, event.club, event.organizer)) {
		issues.push({
			field: 'body.club',
			code: 'invalid',
			message: 'This club has not allowed the organizer to name it.'
		});
	}
	return issues;
}

// Organizer Events (`apps/events/api.py`)

/** Newest start date first, then the newest created, over every organizer the account is in. */
export function organizerEvents(store: MockStore, email: string): MockEvent[] {
	const mine = new Set(store.accountByEmail(email)?.organizers?.map((m) => m.organizer) ?? []);
	return store.state.events
		.filter((e) => mine.has(e.organizer))
		.sort((a, b) => b.startDate.localeCompare(a.startDate) || b.seq - a.seq);
}

/**
 * `can_manage_events`: a member (either role) of the organizer while it is verified, not on
 * the new member hold, on an account with two-factor. Returns the organizer's stored code.
 */
export function managedOrganizer(
	store: MockStore,
	email: string,
	organizer: string
): string | null {
	const account = store.accountByEmail(email);
	const membership = membershipOf(account, organizer);
	if (!account || !hasMfa(account) || !membership?.verified) return null;
	return onHold(account, membership.organizer) ? null : membership.organizer;
}

export function eventOut(event: MockEvent): EventOut {
	return {
		code: event.code,
		name: event.name,
		kind: event.kind,
		organizer: event.organizer,
		club: event.club,
		start_date: event.startDate,
		end_date: event.endDate
	};
}

/** `create_organizer_event`: 403 first, then an unknown club, then the model's checks. */
export function createEvent(store: MockStore, email: string, body: EventCreateIn): EventResult {
	const state = store.state;
	const organizer = managedOrganizer(store, email, body.organizer);
	if (!organizer) return { ok: false, kind: 'forbidden' };
	let club: string | null = null;
	if (body.club != null) {
		const found = findClub(store, body.club);
		if (!found) {
			const message = 'Choose an existing club.';
			return {
				ok: false,
				kind: 'validation',
				issues: [{ field: 'body.club', code: 'invalid', message }]
			};
		}
		club = found.code;
	}
	const event: MockEvent = {
		code: `E-MOCK-${String(state.eventCounter + 1).padStart(4, '0')}`,
		name: body.name.trim(),
		kind: body.kind,
		organizer,
		club,
		startDate: body.start_date,
		endDate: body.end_date,
		hasMatches: false,
		hasUploads: false,
		seq: Math.max(0, ...state.events.map((e) => e.seq)) + 1
	};
	const issues = eventCleanIssues(store, event);
	if (issues.length > 0) return { ok: false, kind: 'validation', issues };
	state.eventCounter += 1;
	state.events.push(event);
	return { ok: true, event };
}

/** The Event, when the account may manage it. Anyone else gets the same 404. */
export function managedEvent(store: MockStore, email: string, code: string): MockEvent | undefined {
	const event = store.state.events.find((e) => looseCode(e.code) === looseCode(code));
	return event && managedOrganizer(store, email, event.organizer) ? event : undefined;
}

/**
 * `update_organizer_event`: only the fields sent change. A new name or date on an Event a
 * match names is a 409; the stored value sent again is not a change.
 */
export function updateEvent(
	store: MockStore,
	email: string,
	code: string,
	body: EventUpdateIn
): EventResult {
	const event = managedEvent(store, email, code);
	if (!event) return { ok: false, kind: 'not_found' };
	const next: MockEvent = {
		...event,
		...(body.name !== undefined ? { name: body.name.trim() } : {}),
		...(body.kind !== undefined ? { kind: body.kind } : {}),
		...(body.start_date !== undefined ? { startDate: body.start_date } : {}),
		...(body.end_date !== undefined ? { endDate: body.end_date } : {})
	};
	const issues = eventCleanIssues(store, next);
	if (issues.length > 0) return { ok: false, kind: 'validation', issues };
	const changed =
		next.name !== event.name ||
		next.startDate !== event.startDate ||
		next.endDate !== event.endDate;
	if (changed && event.hasMatches) return { ok: false, kind: 'conflict' };
	Object.assign(event, next);
	return { ok: true, event };
}

/** `delete_organizer_event`: 409 when a match or a results file names it. */
export function deleteEvent(store: MockStore, email: string, code: string): EventResult {
	const event = managedEvent(store, email, code);
	if (!event) return { ok: false, kind: 'not_found' };
	if (event.hasMatches || event.hasUploads) return { ok: false, kind: 'conflict' };
	store.state.events = store.state.events.filter((e) => e !== event);
	return { ok: true, event };
}

/**
 * `list_organizer_club_grants`, after the two-factor check: by club code, for a member in either
 * role who is not on the new member hold, of an organizer verified or not. Null is a 404.
 */
export function clubGrants(
	store: MockStore,
	email: string,
	organizer: string
): OrganizerClubGrantOut[] | null {
	const account = store.accountByEmail(email);
	const membership = membershipOf(account, organizer);
	if (!membership || onHold(account, membership.organizer)) return null;
	return clubGrantsOf(store)
		.filter((grant) => grant.organizer === membership.organizer)
		.map((grant) => {
			const club = findClub(store, grant.club);
			return {
				club: grant.club,
				name: club?.name ?? '',
				city: club?.city ?? '',
				region: club?.region ?? '',
				created_at: grant.createdAt
			};
		})
		.sort((a, b) => a.club.localeCompare(b.club));
}
