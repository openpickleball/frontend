/**
 * The words for each notification kind, for the in-app list and for web push (frontend#340).
 * This file imports nothing, so the service worker can use it without the rest of the app.
 * `wording.ts` checks the keys against the API's kinds.
 */

/** What a notification says: a title, then one line on what to do or what it means. */
export interface NotificationCopy {
	title: string;
	text: string;
}

/**
 * The wording for each kind. The backend sends no text and no names (ADR 0075), so neither does
 * the app: the match page says which match it is. The old match's page opens for `match_voided`
 * (frontend#573): the notification carries no link to the corrected one. `match_void_disputed` goes
 * to players and to the organizer's members, so its words are true for both.
 */
export const NOTIFICATION_COPY = {
	match_confirmation_requested: {
		title: 'A match needs your confirmation',
		text: 'Confirm the score, or dispute it if it is wrong.'
	},
	match_disputed: {
		title: 'A match was disputed',
		text: "It doesn't count while the dispute is open."
	},
	match_held: {
		title: 'A match is on hold',
		text: 'It may repeat another match. Vouch for it if it is right.'
	},
	match_recorded: {
		title: 'A match was recorded',
		text: 'Open it to check the score, and to see if it still needs your confirmation.'
	},
	match_voided: {
		title: 'A match was voided',
		text: 'An organizer removed it or corrected it, so it no longer counts.'
	},
	match_void_disputed: {
		title: 'The void of a match was disputed',
		text: "The match stays voided while the dispute is open. For some event matches, the event's organizer can settle the dispute."
	},
	data_export_ready: {
		title: 'Your data export is ready',
		text: 'Use the link in the email we sent you.'
	}
} as const satisfies Record<string, NotificationCopy>;

/** For a kind this version of the app does not know yet. */
export const UNKNOWN_COPY: NotificationCopy = {
	title: 'Something changed',
	text: 'Open it to see what.'
};

/** A push that groups several notifications (kind `notifications`). Push only. */
export const GROUPED_COPY: NotificationCopy = {
	title: 'You have new notifications',
	text: 'Open the app to see them.'
};

/** The words for a kind, or `UNKNOWN_COPY` for a kind this version does not know. */
export function copyForKind(kind: string): NotificationCopy {
	const copy: Partial<Record<string, NotificationCopy>> = NOTIFICATION_COPY;
	return (Object.hasOwn(copy, kind) && copy[kind]) || UNKNOWN_COPY;
}
