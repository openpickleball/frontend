/** Every string of an Event's matches: the list, a match's page, and changing or adding one. */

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
export const VOIDED_NOTE = "This match was voided. It doesn't count, and it can't be changed.";

// Voiding a match, and what a refused change says.

export const VOID_MATCH = 'Void this match';
export const VOID_DIALOG_TITLE = 'Void this match?';
export const VOID_MEANS = 'The match stops counting, and its players are told. This is final.';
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
