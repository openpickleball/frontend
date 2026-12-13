/** Every string of an Event's matches: the list, a match's page, and changing or adding one. */
import { MATCH_MAX_AGE_DAYS } from '#lib/domain/index.js';

export const MATCHES_TITLE = 'Matches';
export const MATCHES_LABEL = 'Matches of this Event';
export const MATCH_PAGES_LABEL = 'Match pages';
export const LOADING_MATCHES = 'Loading matches…';
export const NO_MATCHES_TITLE = 'No matches yet';
export const NO_MATCHES_TEXT = 'Matches you upload or add to this Event show here.';
export const MATCHES_PAST_THE_END = 'There are no matches on this page';

export const MATCH_TITLE = 'Match';
export const BACK_TO_EVENT = 'Back to the Event';
export const LOADING_MATCH = 'Loading the match…';
export const MATCH_NOT_FOUND = "We couldn't find this match in this Event.";
export const MATCH_LOAD_ERROR = "We couldn't load this match.";

export const CHANGE_TITLE = 'Change this match';
export const changeUntil = (date: string) => `You can correct or void this match until ${date}.`;
export const CHANGES_IN_TRIAL =
	"You can't add or change matches while your organizer is in its trial.";
export const CHANGES_CLOSED =
	'This Event ended more than 30 days ago, so you can no longer add or change its matches.';
export const ADD_NOT_STARTED = 'You can add matches from the day the event starts.';
export const OWN_DISPUTED =
	'You played in this match and it is disputed, so another member of your organizer has to change it.';
export const SETTLES_DISPUTE =
	'This match is disputed. Correcting or voiding it also settles the dispute.';
export const KEEP_SCORE = 'To keep the score as it is, settle the dispute instead.';
export const SETTLE_DISPUTE_LINK = 'Settle the dispute';
export const VOIDED_NOTE = "This match was voided. It doesn't count.";

// Voiding a match, and what a refused change says.

export const VOID_MATCH = 'Void this match';
export const VOID_DIALOG_TITLE = 'Void this match?';
export const VOID_MEANS = 'The match stops counting, and its players are told.';
export const VOID_SUBMIT = 'Void the match';
export const VOIDED_TOAST = 'Match voided.';
export const REASON_LABEL = 'Reason';
export const SENDING = 'Sending…';

export const CHANGE_NOT_FOUND =
	"You can't change this match. If you played in it and it was disputed, another member of your organizer has to change it.";
export const ADD_NOT_FOUND =
	"You can't add a match to this Event. It may have been deleted, or you may no longer manage it.";
export const ALREADY_CHANGED =
	'This match was already corrected or voided, so nothing was changed now.';
export const MATCH_IN_TRIAL =
	"You can't change this match. Your organizer is in its trial, or the match was recorded during it.";
export const MAYBE_SAVED =
	"We can't tell if this was saved. Check the Event's matches before you try again.";

// Correcting and adding a match.

export const CORRECT_MATCH = 'Correct this match';
export const ADD_MATCH = 'Add a match';
export const BACK_TO_MATCH = 'Back to the match';
export const LEFT_OUT_NOTE = 'A player left out is told the match no longer counts for them.';
export const PRIVATE_PLAYER_NOTE =
	"This match has a private player, so the app can't fill in their place. Enter their OPEN code if you have it, or go back and void the match instead.";
export const dateOutside = (start: string, end: string) =>
	start === end
		? `Choose the Event's date, ${start}.`
		: `Choose a date within the Event's dates, ${start} to ${end}.`;
const CORRECT_NOTE = 'This voids the match and records the corrected one with a new match code.';
/** Said under the save button, by where the match stands. */
export const correctNote = (status: 'pending' | 'confirmed' | 'disputed') =>
	status === 'pending'
		? `${CORRECT_NOTE} The corrected match still waits for its players to confirm it.`
		: status === 'disputed'
			? `${CORRECT_NOTE} The corrected match is confirmed. It also settles the dispute.`
			: `${CORRECT_NOTE} The corrected match is confirmed.`;
export const ADD_NOTE = `Add a match within ${MATCH_MAX_AGE_DAYS} days of the day it was played. It is recorded as confirmed, and its players are told.`;
export const CORRECTED_TOAST = 'Correction saved.';
export const CORRECTED_PENDING_TOAST =
	'Correction saved. The match still waits for its players to confirm it.';
export const ADDED_TOAST = 'Match added.';
/** The add repeated a match of the Event: one that was pending, or that the member's own earlier add confirmed. */
export const ADDED_REPEAT_TOAST = 'This match was already recorded. It is now confirmed.';
/** The add confirmed a pending match of another Event, which keeps that Event. */
export const ADDED_OTHER_EVENT_TOAST =
	"This match was already recorded for another event. It is now confirmed. It isn't in this event's list, so you can't correct or void it here.";
export const ADDED_REPORT_TOAST =
	"The players had already reported this match. It is now confirmed. It isn't in this event's list, so you can't correct or void it here.";
