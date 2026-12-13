import {
	needsViewerConfirmation,
	otherSide,
	waitingOnOtherTeam,
	type Match
} from '#lib/domain/index.js';
import type { HoldState } from './cache.svelte.js';

/** A button the status panel can offer. Each one maps to a match action on the match page. */
export type PanelAction = 'confirm' | 'dispute' | 'withdraw' | 'vouch' | 'correct';

/**
 * What the status panel says about a match and what it offers: a title, one sentence and the
 * buttons, in order. Longer explanations go in info popovers (frontend#285), not here. The panel
 * and the match page both read this, so a new status or action only needs a case here and a
 * button there.
 */
export type MatchStatusCopy = {
	title: string;
	text: string;
	actions: PanelAction[];
};

// The explanations below left the status panel's sentence in frontend#286. The info popovers
// (frontend#285, `statusInfo` below) use DISPUTE_ENDS, DISPUTE_ENDS_EVENT and HOLD_ENDS.
// plans/ux-cleanup/plan.md lists them all.

/**
 * How a dispute ends on a match with no Event, a Club-only match included: only its players
 * settle it, since a match without an Event has no organizer level (backend ADR 0034). The API
 * gives no end date (the period is a backend setting), so this promises none.
 */
export const DISPUTE_ENDS =
	"A dispute ends when every player who disputed the match withdraws. If no one settles it in time, the match is voided and doesn't count.";

/**
 * How a dispute ends on a match with an Event: its players withdraw, and for some matches the
 * Event's organizer can settle it too. `MatchOut` doesn't say whether the match was recorded
 * during the organizer's trial, when only a withdrawal ends it, so this is true either way.
 */
export const DISPUTE_ENDS_EVENT =
	"A dispute ends when every player who disputed the match withdraws. For some event matches, the event's organizer can also settle it. If no one settles it in time, the match is voided and doesn't count.";

/**
 * What a voided match may have become. `MatchOut` doesn't link a match to its correction, so
 * this can't say whether this one was corrected.
 */
export const VOIDED_CORRECTED =
	'If a player corrected this match, the corrected match is in your match history, with a new code.';

/**
 * Why a match is on hold. The API never names the other match, so neither does the copy. The
 * backend's hold email says the same.
 */
export const HOLD_WHY =
	"Another match on OPEN has the same teams and date as this one, but other scores. Both matches are on hold and don't count until each one is vouched for.";

/**
 * How a hold ends when no one settles it. The API gives no end date (the period is a backend
 * setting), so this promises none.
 */
export const HOLD_ENDS =
	'If no one settles the hold within a set time, the newer of the two matches is voided, as long as the older one is confirmed by then.';

/** What a correction does. */
export const CORRECT_NOTE =
	'To fix a wrong score, correct it. This match is then voided, and the corrected one counts once a player on the other team confirms it.';

/**
 * Why the correction page shows no form for a match with an Event. The backend answers 404 for
 * one, and `canCorrect` keeps the panel from offering it. Names no organizer.
 */
export const CORRECT_EVENT_NOTE =
	"Only the event's organizer can change a match played at an event.";

/**
 * Why the correction page shows no form for a match with a Club and no Event. Any player in a
 * match may correct it, whoever recorded it: the backend refuses this one because it has a Club.
 */
export const CORRECT_CLUB_NOTE = "A match recorded for a club can't be corrected by its players.";

/**
 * Why the correction page shows no form for a match an app sent with no Event. Its players can't
 * correct it (the backend answers 404).
 */
export const CORRECT_APP_NOTE = "A match an app sent can't be corrected by its players.";

/** Added to the correction page's reason when the status panel offers the player Dispute. */
export const CORRECT_CLUB_DISPUTE = 'If the score is wrong, dispute the match instead.';

/** Added to the correction page's reason for a confirmed match the player may dispute first. */
export const CORRECT_AFTER_DISPUTE =
	'If the score is wrong, dispute the match first. A player in it may then be able to correct the score.';

/**
 * Shown when a dispute changed nothing: the backend answers a second dispute with the match as it
 * was. The app offers Dispute only with `canDispute`, so this is for a page that was out of date.
 */
export const DISPUTE_USED = "You already disputed this match once, so you can't dispute it again.";

/**
 * Who disputes a disputed match, as the player reads it. `you` only with an open dispute of theirs,
 * as the API answers it (`canWithdrawDispute`): their latest decision can be a dispute the
 * organizer settled, before another player disputed the match. `withdrawn` when they withdrew
 * theirs and another player still disputes it.
 */
function disputedBy(match: Match): 'you' | 'withdrawn' | 'other' {
	if (match.canWithdrawDispute) return 'you';
	return match.viewerDecision === 'withdraw' ? 'withdrawn' : 'other';
}

const HELD_DISPUTE = {
	you: "You disputed this match, and it's also on hold.",
	withdrawn: "Another player still disputes this match, and it's also on hold.",
	other: "A player disputed this match, and it's also on hold."
};

const DISPUTE = {
	you: "You disputed this match, so it doesn't count for now.",
	withdrawn: 'You withdrew your dispute, but another player still disputes this match.',
	other: "A player disputed this match, so it doesn't count for now."
};

/** The vouch button, while the viewer's side has not vouched. */
function vouchAction(hold: HoldState): PanelAction[] {
	return hold.vouched ? [] : ['vouch'];
}

/** The one sentence for a held match that is not disputed, from who has vouched. */
function holdLine(match: Match, hold: HoldState): string {
	if (!hold.vouched) {
		return "Another match has the same teams and date but other scores, so this one doesn't count yet.";
	}
	return match.viewerSide === null
		? 'Your organizer vouched for this match, and the hold ends once the other match is vouched for too.'
		: 'Your team vouched for this match, and the hold ends once the others vouch too.';
}

/**
 * The status panel's copy for a held match. A disputed match keeps its dispute title and says it
 * is on hold too. A pending or confirmed match reads "On hold" first, since it doesn't count
 * either way. The buttons still offer what the match itself needs, such as Confirm.
 */
function heldCopy(match: Match, hold: HoldState): MatchStatusCopy {
	const base = statusCopy(match);
	if (match.status === 'disputed') {
		return {
			...base,
			text: HELD_DISPUTE[disputedBy(match)],
			actions: [...base.actions, ...vouchAction(hold)]
		};
	}
	return {
		title: 'On hold',
		text: holdLine(match, hold),
		actions: [...base.actions, ...vouchAction(hold)]
	};
}

/**
 * The status panel's copy for a match, from its status and the signed-in player's decision. Pass
 * `hold` when the holds list says the match is held: `MatchOut` itself can't say so.
 */
export function matchStatusCopy(match: Match, hold?: HoldState): MatchStatusCopy {
	const copy = hold && match.status !== 'voided' ? heldCopy(match, hold) : statusCopy(match);
	if (!canCorrect(match)) return copy;
	// A wrong score is the common problem, so Correct comes before Dispute (frontend#569).
	const at = copy.actions.indexOf('dispute');
	const actions = at < 0 ? [...copy.actions, 'correct' as const] : [...copy.actions];
	if (at >= 0) actions.splice(at, 0, 'correct');
	return { ...copy, actions };
}

/**
 * True when the signed-in player may try to correct the match (backend#267): it is pending or
 * disputed, it has no Event and no Club and no app sent it (the backend answers 404 for each),
 * they played in it, and every player in it has a code, since a correction names the same players and the API gives
 * no code for a private player. The backend decides (rule 6).
 */
export function canCorrect(match: Match): boolean {
	return (match.status === 'pending' || match.status === 'disputed') && playersMayCorrect(match);
}

/** `canCorrect` without the status: what a confirmed match needs for a correction after a dispute. */
function playersMayCorrect(match: Match): boolean {
	if (match.event !== null || match.club !== null || match.sentByApp !== null) return false;
	if (!match.viewerSide) return false;
	return [...match.teamA.players, ...match.teamB.players].every((player) => player.code !== null);
}

/**
 * True when the signed-in player may dispute this confirmed match, as the API answers it. The match
 * page offers it under Details, not in the status panel. The backend decides (rule 6).
 */
export function canDisputeConfirmed(match: Match): boolean {
	return match.status === 'confirmed' && match.canDispute;
}

/** True when a dispute of this confirmed match may let one of its players correct the score. */
export function correctableAfterDispute(match: Match): boolean {
	return canDisputeConfirmed(match) && playersMayCorrect(match);
}

/** Dispute's label. Next to Correct the score, it says what a correction can't fix. */
export function disputeLabel(match: Match): string {
	return match.status === 'pending' && canCorrect(match)
		? "Didn't happen or wrong players"
		: 'Dispute';
}

// `MatchOut` doesn't say whether the organizer can settle this match's disputes (see
// DISPUTE_ENDS_EVENT).
const ORGANIZER_MAY_SETTLE =
	"For some event matches, the event's organizer can settle the dispute.";

/**
 * What happens after a dispute of a confirmed match, for the section under Details. It promises
 * no outcome, and doesn't say the match stops counting, since a held one doesn't count already.
 */
export function disputeSectionText(match: Match): string {
	const text = "If you dispute this match, it doesn't count while it's disputed.";
	if (match.event) return `${text} ${ORGANIZER_MAY_SETTLE}`;
	return correctableAfterDispute(match)
		? `${text} A player in it may then be able to correct the score.`
		: text;
}

/** The dispute dialog's words: its title, its text and the button that disputes. */
export type DisputeCopy = { title: string; description: string; action: string };

export function disputeCopy(match: Match): DisputeCopy {
	const marks = "marks the match as disputed, and it doesn't count while it's disputed.";
	const once = 'You can withdraw your dispute later, but you can only dispute a match once.';
	if (match.status === 'pending' && canCorrect(match)) {
		return {
			title: 'Is this match wrong?',
			description: `If only the score is wrong, correct the score instead. Disputing ${marks} ${once}`,
			action: 'Dispute match'
		};
	}
	const next = match.event
		? `${ORGANIZER_MAY_SETTLE} `
		: correctableAfterDispute(match)
			? 'A player in the match may then be able to correct the score. '
			: '';
	const description = `This ${marks} ${next}${once}`;
	return match.status === 'pending'
		? { title: 'Dispute this score?', description, action: 'Dispute score' }
		: { title: 'Dispute this match?', description, action: 'Dispute match' };
}

function statusCopy(match: Match): MatchStatusCopy {
	const decision = match.viewerDecision;
	switch (match.status) {
		case 'confirmed':
			return {
				title: 'Confirmed',
				text:
					decision === 'confirm'
						? 'You confirmed this score, and it counts in your match history.'
						: 'This score is confirmed, and it counts in your match history.',
				actions: []
			};
		case 'disputed':
			// `canDispute` can be true here, but the app offers no Dispute on a disputed match.
			return {
				title: 'Disputed',
				text: DISPUTE[disputedBy(match)],
				actions: match.canWithdrawDispute ? ['withdraw'] : []
			};
		case 'voided':
			return {
				title: 'Voided',
				text: "This match was voided, so it doesn't count towards anyone's history.",
				actions: []
			};
		default:
			break;
	}
	const confirmed = match.confirmedBySide;
	if (!match.viewerSide || !confirmed) {
		return {
			title: 'Waiting for confirmation',
			text: 'This match counts once a player on each team confirms the score.',
			actions: []
		};
	}
	if (needsViewerConfirmation(match)) {
		const otherConfirmed = confirmed[otherSide(match.viewerSide)];
		return {
			title: 'Is this the right score?',
			text:
				decision === 'withdraw'
					? "You withdrew your dispute, so you can't dispute this match again."
					: otherConfirmed
						? 'The other team confirmed this score, and the match counts once your team does too.'
						: 'The match counts once a player on each team confirms this score.',
			actions: match.canDispute ? ['confirm', 'dispute'] : ['confirm']
		};
	}
	if (!waitingOnOtherTeam(match)) {
		return {
			title: 'Waiting for confirmation',
			text: 'This match counts once a player on each team confirms the score.',
			actions: []
		};
	}
	return {
		title: 'Waiting for the other team',
		text: `${
			decision === 'confirm'
				? 'You confirmed this score'
				: 'A player on your team confirmed this score'
		}, and the match counts once a player on the other team confirms it too.`,
		actions: []
	};
}

/**
 * True when the status panel offers the player something to do, so its edge reads "needs your
 * action". A correction alone doesn't count: it is there for when the score is wrong, not a step
 * the match waits on.
 */
export function hasActions(match: Match, hold?: HoldState): boolean {
	return matchStatusCopy(match, hold).actions.some((action) => action !== 'correct');
}

/**
 * The edge of the status panel, which carries its meaning: `disputed` (danger) for a disputed
 * match, `held` (warning) for a match on hold, `action` (neutral, strong) when the player has
 * something to do, and `plain` otherwise.
 */
export type PanelTone = 'disputed' | 'held' | 'action' | 'plain';

export function panelTone(match: Match, hold?: HoldState): PanelTone {
	if (match.status === 'disputed') return 'disputed';
	if (hold && match.status !== 'voided') return 'held';
	return hasActions(match, hold) ? 'action' : 'plain';
}

/**
 * True when the status panel has nothing to add to the badge: a confirmed match that is not on
 * hold. The page drops the panel then, unless it has a one-visit line or an error to show.
 */
export function panelIsQuiet(match: Match, hold?: HoldState): boolean {
	return match.status === 'confirmed' && hold === undefined;
}

/**
 * What an info popover explains (frontend#285): the info button's name, which says what it
 * explains, and each term in a sentence or two.
 */
export type StatusInfo = {
	label: string;
	terms: { term: string; text: string }[];
};

/** Why a held match doesn't count, once the panel's sentence has said there is another match. */
export const HOLD_COUNTS = `Both matches are on hold and don't count until each one is vouched for. ${HOLD_ENDS}`;

/** What a vouch says, for a player in the match. */
export const VOUCH_MEANS =
	"To vouch is to say this is a separate match, not a repeat of the other one. One player from each team needs to vouch, and you can't undo a vouch.";

/** What a vouch says, for a member of the event's organizer, who did not play in it. */
export const VOUCH_MEANS_ORGANIZER =
	"To vouch is to say this is a separate match, not a repeat of the other one. You vouch as a member of the event's organizer, and you can't undo a vouch.";

/** The button's name for the terms it explains, such as "What does disputed mean?". */
function infoFor(terms: StatusInfo['terms']): StatusInfo | null {
	if (terms.length === 0) return null;
	const names = terms.map((item) => item.term.toLowerCase());
	const label =
		names.length === 1
			? `What does ${names[0]} mean?`
			: `What do ${names.slice(0, -1).join(', ')} and ${names.at(-1)} mean?`;
	return { label, terms };
}

/**
 * The status panel's info popover, or null when its title needs none. It says how a dispute ends,
 * why a held match doesn't count and, while the panel asks for one, what a vouch is. The panel's
 * own sentence already says what happened, so the popover doesn't repeat it.
 */
export function statusInfo(match: Match, hold?: HoldState): StatusInfo | null {
	const terms: StatusInfo['terms'] = [];
	if (match.status === 'disputed') {
		terms.push({
			term: 'Disputed',
			text: match.event === null ? DISPUTE_ENDS : DISPUTE_ENDS_EVENT
		});
	}
	if (hold && match.status !== 'voided') {
		terms.push({ term: 'On hold', text: HOLD_COUNTS });
		if (!hold.vouched) {
			terms.push({
				term: 'Vouch',
				text: match.viewerSide === null ? VOUCH_MEANS_ORGANIZER : VOUCH_MEANS
			});
		}
	}
	return infoFor(terms);
}
