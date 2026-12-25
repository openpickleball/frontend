/**
 * What the app says when an organizer settles a dispute on its Event's match: the match page's
 * "Settle this dispute" section and dialog, and the correction page. Display only: the backend
 * decides who may settle (backend ADR 0034, ADR 0043), also when the dispute is of a void (ADR 0131).
 */
import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	isAppError,
	waitText,
	type AppError
} from '#lib/api/index.js';
import {
	REASON_MISSING_MESSAGE,
	SETTLE_CONFLICT_MESSAGE,
	SETTLE_NOT_FOUND_MESSAGE,
	SETTLE_REASON_MAX_LENGTH,
	SETTLE_REASON_NOTE,
	SETTLE_SUBMIT_NOTE,
	SETTLE_VOID_CONFLICT_MESSAGE
} from '#lib/features/record-match/index.js';
import type { DisputeOutcome, SettledStanding, VoidDisputeOutcome } from './services.js';

export const SETTLE_TITLE = 'Settle this dispute';
export const SETTLE_TEXT = "As this event's organizer, you can settle this dispute.";
export const CONFIRM_OR_VOID = 'Confirm or void';
export const CORRECT_SCORE = 'Correct the score';

// The same section for a voided match, whose void is disputed (backend ADR 0131).
export const SETTLE_VOID_TEXT =
	"A player disputed the void of this match. As this event's organizer, you can settle the dispute. The match stays voided meanwhile.";
export const KEEP_OR_RESTORE = 'Keep or restore';
export const RECORD_RIGHT_RESULT = 'Record the right result';

/** How a dispute is settled without a correction: of a score, or of a void. */
export type SettleOutcome = DisputeOutcome | VoidDisputeOutcome;

export const OUTCOME_LEGEND = 'How to settle it';
export const OUTCOME_MISSING = 'Choose how to settle it.';
export const OUTCOME_ORDER: readonly DisputeOutcome[] = ['confirmed', 'voided'];
export const VOID_OUTCOME_ORDER: readonly VoidDisputeOutcome[] = ['upheld', 'restored'];
export const OUTCOME_LABELS: Record<SettleOutcome, string> = {
	confirmed: 'Confirm the score',
	voided: 'Void the match',
	upheld: 'Keep the void',
	restored: 'Restore the match'
};
/** What each outcome means for the match, said under its label. */
export const OUTCOME_MEANS: Record<SettleOutcome, string> = {
	confirmed: "The match counts, unless it's on hold.",
	voided: "It doesn't count.",
	upheld: "The match stays voided and doesn't count.",
	restored: "It's recorded again as a new match with a new code."
};

export const REASON_LABEL = 'Reason';
export const REASON_MISSING = REASON_MISSING_MESSAGE;
/** The longest reason the backend takes. */
export const REASON_MAX_LENGTH = SETTLE_REASON_MAX_LENGTH;
/** Said next to every reason field: the reason is kept for good. */
export const REASON_NOTE = SETTLE_REASON_NOTE;

export const SEND_SETTLE = 'Settle the dispute';
export const SENDING = 'Sending…';

/** After a dispute is settled as confirmed, by where the match stands then (`toastStanding`). */
export const CONFIRMED_TOAST: Record<SettledStanding, string> = {
	counts: 'Dispute settled. The match counts.',
	held: "Dispute settled. The match is on hold, so it doesn't count yet. See Held matches.",
	unknown: 'Dispute settled. The score is confirmed.'
};
export const VOIDED_TOAST = 'Dispute settled. The match was voided.';
/** A restored match can be put on hold as a near copy, so its words don't say that it counts. */
export const VOID_SETTLED_TOAST: Record<VoidDisputeOutcome, string> = {
	upheld: 'Dispute settled. The match stays voided.',
	restored: 'Dispute settled. The match was recorded again with a new code.'
};
/** After a correction, by where the corrected match stands then: it can land on hold as well. */
export const CORRECTED_TOAST: Record<SettledStanding, string> = {
	counts: 'Correction saved. The corrected match counts.',
	held: "Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches.",
	unknown: 'Correction saved.'
};
export const VOID_CORRECTED_TOAST =
	'Dispute settled. The right result was recorded as a new match.';

/** Said under the correction's submit button. */
export const CORRECT_SUBMIT_NOTE = SETTLE_SUBMIT_NOTE;

export const NO_LONGER_DISPUTED = SETTLE_CONFLICT_MESSAGE;
export const VOID_NO_LONGER_DISPUTED = SETTLE_VOID_CONFLICT_MESSAGE;
const CANT_RESTORE = "The match can't be restored as it was recorded.";
const RESTORE_DUPLICATE =
	"This result was already recorded again as another match, so this one can't be restored. You can keep the void.";
/** A restore's 404 while the dispute is still in the member's list: a Club's consent is missing. */
export const RESTORE_NEEDS_CONSENT =
	"This match can't be restored now. It needs the club's consent, and your organizer doesn't have it. You can keep the void.";
export const CANT_SETTLE =
	"You can't settle this dispute. You may no longer be a member of its organizer.";
export const CANT_SETTLE_CORRECTION = SETTLE_NOT_FOUND_MESSAGE;
export const BACK_TO_DISPUTES = 'Back to disputes';

/** The correction page, opened for a match the disputes list doesn't have. */
export const NOT_OPEN_TO_SETTLE =
	"This dispute isn't open for you to settle. It may have been settled already.";
/** The correction page, for a match with a hidden player. */
export const HIDDEN_PLAYER_NOTE =
	"A player in this match has a deleted or inactive account, so the app can't name them in a correction. You can still confirm or void the match.";
export const VOID_HIDDEN_PLAYER_NOTE =
	"A player in this match has a deleted or inactive account, so the app can't name them in a correction. You can still keep the void or restore the match.";
/** The correction page's intro. */
export const CORRECT_TEXT =
	"Fix the date, the scoring or the games. The corrected match replaces this one, and counts unless it's on hold.";
export const CORRECT_VOID_TEXT =
	'Fix the date, the scoring or the games. Saving records the right result as a new match.';

// The organizer area's list.
export const DISPUTES_TITLE = 'Disputes to settle';
export const DISPUTES_LABEL = 'Disputes to settle';
/** Names each of the organizer area's lists when it didn't load. Held matches uses its title. */
export const DISPUTES_LIST = 'Disputes';
export const VOID_DISPUTES_LIST = 'Disputed voids';
/** Its list of matches whose void is disputed. */
export const VOID_DISPUTES_TITLE = 'Disputed voids to settle';
export const VOID_DISPUTES_TEXT =
	'A player disputed the void of these matches. They stay voided while you settle the dispute.';
/** For both lists of disputed voids: this one, and the player's on Matches. */
export const VOID_DISPUTES_LOADING = 'Loading disputed voids…';
export const VOID_DISPUTES_PAGES = 'Disputed void pages';
/** Its list of held matches: to vouch for, vouched for, or disputed. The line has to fit each. */
export const HOLDS_TITLE = 'Held matches';
export const HOLDS_TEXT =
	'Each of these has the same teams and date as another match. None of them counts before both matches are vouched for. Open a match to see what it needs.';
export const HOLDS_LOADING = 'Loading held matches…';
export const HOLDS_PAGES = 'Held match pages';
export const HOLDS_PAST_THE_END = 'There are no held matches on this page';
export const DISPUTES_EMPTY_TITLE = 'No disputes to settle';
export const DISPUTES_EMPTY_TEXT = "Disputes on your Events' matches show here.";
export const DISPUTES_NEED_TWO_FACTOR = 'You need two-factor sign-in to see and settle disputes.';
export const DISPUTES_PAST_THE_END = 'There are no disputes on this page';
export const BACK_TO_NEWEST = 'Back to the newest';
/** The correction page, for a member without two-factor. */
export const SETTLE_NEEDS_TWO_FACTOR = 'You need two-factor sign-in to settle disputes.';
/** The match page's not found text, for a member without two-factor. */
export const MATCH_NEEDS_TWO_FACTOR =
	"To settle a dispute on your event's match, you need two-factor sign-in.";
export const TWO_FACTOR_LINK = 'Set up two-factor';

/** Why a settle call did not go through. `kind` lets the page react to a 409 or a 404. */
export type SettleProblem = {
	kind: 'conflict' | 'not_found' | 'other';
	text: string;
	/** What the API said about the recorded match, when it can't be restored. */
	reasons?: string[];
	/** Recording the right result instead would settle it, so offer that. */
	correct?: boolean;
};

const FAILED = "We couldn't settle the dispute. Try again.";

/** What the API said about the match itself: a restore's 422 names its fields under `match`. */
function matchReasons(cause: AppError): string[] {
	const ofMatch = Object.entries(cause.fields).filter(
		([field]) => field === 'match' || field.startsWith('match.')
	);
	return [...new Set(ofMatch.flatMap(([, messages]) => messages))];
}

/**
 * `uphold` and `restore` are the two ways to settle the dispute of a void. A restore's 404 can also
 * be a missing consent, with the dispute still open: the dialog reads the list to tell them apart.
 */
export function settleProblem(
	cause: unknown,
	action: 'resolve' | 'correct' | 'uphold' | 'restore'
): SettleProblem {
	const other = (text: string): SettleProblem => ({ kind: 'other', text });
	if (!isAppError(cause)) return other(FAILED);
	if (cause.kind === 'conflict') {
		const ofVoid = action === 'uphold' || action === 'restore';
		return { kind: 'conflict', text: ofVoid ? VOID_NO_LONGER_DISPUTED : NO_LONGER_DISPUTED };
	}
	if (action === 'restore') {
		if (cause.kind === 'duplicate') return other(RESTORE_DUPLICATE);
		const reasons = cause.kind === 'validation' ? matchReasons(cause) : [];
		if (reasons.length > 0) return { ...other(CANT_RESTORE), reasons, correct: true };
	}
	if (cause.kind === 'not_found') {
		return { kind: 'not_found', text: action === 'correct' ? CANT_SETTLE_CORRECTION : CANT_SETTLE };
	}
	// The account needs two-factor, or this session has not passed it: say that, as `actionProblem` does.
	if (cause.code === MFA_REQUIRED) return other(cause.message);
	// The account is held until the player accepts the updated terms (backend ADR 0082).
	if (cause.code === AGREEMENTS_REQUIRED) return other(cause.message);
	if (cause.kind === 'network') return other('This needs a connection. Check it, then try again.');
	if (cause.kind === 'throttled') {
		return other(`Too many requests. Try again ${waitText(cause.retryAfter ?? null)}.`);
	}
	if (cause.kind === 'unauthenticated') return other('Your session ended. Sign in again.');
	return other(FAILED);
}

/** Above the disputes list while an organizer is in its trial, which the list leaves out (backend#376). */
export const DISPUTES_TRIAL_NOTE = "Matches recorded during your trial aren't listed here.";
/** Behind "What this means" under it. */
export const DISPUTES_TRIAL_MORE =
	'Only their players can settle a dispute on them, by withdrawing it. Once the trial ends, you can settle disputes on matches recorded after it.';
export const DISPUTES_TRIAL_ABOUT = 'for disputes in the trial';
/** In place of the lists for a member with no player profile, with the link to make one. */
export const DISPUTES_NEED_PROFILE =
	'You need a player profile to see disputes and held matches here.';
export const FINISH_PROFILE = 'Finish your player profile';
