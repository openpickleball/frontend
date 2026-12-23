/**
 * When an organizer may change an Event's matches, so the pages can hide what the backend would
 * refuse. Display only: the backend decides (its ADRs 0126 and 0130).
 */
import { todayLocal, type Match, type OrganizerEvent } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import {
	ADD_NOT_STARTED,
	CHANGES_CLOSED,
	CHANGES_IN_TRIAL,
	OWN_DISPUTED
} from './event-match-copy.js';

/** How many days after an Event's end date its matches can still change. */
const CHANGE_WINDOW_DAYS = 30;

/** The last day (UTC) an Event's matches can change, as `YYYY-MM-DD`. */
export function lastChangeDay(event: Pick<OrganizerEvent, 'endDate'>): string {
	const day = new Date(`${event.endDate}T00:00:00Z`);
	day.setUTCDate(day.getUTCDate() + CHANGE_WINDOW_DAYS);
	return day.toISOString().slice(0, 10);
}

/** Whether the Event ended too long ago for any change of its matches. */
export const windowClosed = (event: Pick<OrganizerEvent, 'endDate'>): boolean =>
	new Date().toISOString().slice(0, 10) > lastChangeDay(event);

/** Whether the Event's organizer is in its trial, as far as the member's memberships say. */
export const inTrial = (event: Pick<OrganizerEvent, 'organizer'>): boolean =>
	session.organizers?.find((one) => one.organizer === event.organizer)?.in_trial ?? false;

/**
 * Why none of the Event's matches can be added or changed one by one now, or null. The trial first,
 * as the backend checks. In the trial uploads still work, and so does the void of a whole one.
 */
export function changesBlocked(event: OrganizerEvent): string | null {
	if (inTrial(event)) return CHANGES_IN_TRIAL;
	if (windowClosed(event)) return CHANGES_CLOSED;
	return null;
}

/** Why no match can be added to the Event now, or null. */
export function addBlocked(event: OrganizerEvent): string | null {
	const blocked = changesBlocked(event);
	if (blocked) return blocked;
	// The record form takes no date after the member's own today, so adding opens with that day.
	return event.startDate > todayLocal() ? ADD_NOT_STARTED : null;
}

/**
 * Why this member can't change this match now, or null. The backend refuses a change of a match
 * with a dispute to a member who played in it.
 */
export function matchBlocked(event: OrganizerEvent, match: Match): string | null {
	if (match.status === 'disputed' && match.viewerSide !== null) return OWN_DISPUTED;
	return changesBlocked(event);
}
