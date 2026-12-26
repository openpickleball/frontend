/**
 * The text of `rating_change_explanation`, a small copy of the backend's rules and exact sentences
 * in `apps/ratings/explanations.py` (ADR 0166), so the text keeps in step when a test edits a
 * match. This is mock data only. The app never builds or checks such a text: it shows what the
 * backend sends.
 */

export const CANNOT_EXPLAIN = "We can't explain this change.";
export const NO_CHANGE = "We don't have a rating change to show for this match.";

const NEW_PLAYER =
	'Ratings move more while OPEN is still getting to know a player, and less as they play more.';
const SELF_REPORTED =
	'Matches that players report themselves move ratings less than league or tournament matches. ' +
	'When the same two teams report several within 90 days, each one counts less than the one before.';

/** A reliability under this is New (`BUILDING_FROM` in `apps/ratings/reliability.py`). */
const BUILDING_FROM = 30;

/** A match that counts, from the side of the player the text is for. */
export type ExplainedMatch = {
	/** The change to their rating. */
	delta: number;
	/** The share of the points their team won, 0 to 1. */
	actual: number;
	/** The share the ratings predicted. Undefined for a made-up match that has none. */
	expected: number | undefined;
	/** Null for a match with no winner. */
	won: boolean | null;
	singles: boolean;
	/** Their reliability in the format, 0 to 100. */
	reliability: number;
	selfReported: boolean;
};

/** A share as a whole percentage, a half going up, without the float noise of 1 minus a share. */
const wholePercent = (share: number) => Math.round(Number((share * 100).toFixed(3)));

export function explainChange(match: ExplainedMatch): string {
	const text = reason(match);
	if (text === null) return CANNOT_EXPLAIN;
	if (match.reliability < BUILDING_FROM) return `${text} ${NEW_PLAYER}`;
	return match.selfReported ? `${text} ${SELF_REPORTED}` : text;
}

function reason(match: ExplainedMatch): string | null {
	const { delta, won } = match;
	if (match.expected === undefined) return null;
	const team = match.singles ? 'You' : 'Your team';
	const actual = wholePercent(match.actual);
	const expected = wholePercent(match.expected);
	if (actual === expected) {
		return (
			`${team} won ${actual}% of the points, about what OPEN expected from the ratings before ` +
			'the match. Your rating barely changed.'
		);
	}
	if (delta !== 0 && delta > 0 !== match.actual > match.expected) return null;
	const wonAndDown = won === true && delta < 0;
	const lostAndUp = won === false && delta > 0;
	const opening = wonAndDown
		? `${team} won the match with ${actual}% of the points.`
		: lostAndUp
			? `${team} lost the match with ${actual}% of the points.`
			: `${team} won ${actual}% of the points.`;
	const way = delta > 0 ? 'up' : 'down';
	let ending: string;
	if (delta === 0) ending = 'Your rating stayed the same.';
	else if (Math.abs(delta) < 0.005) ending = `Your rating went ${way}, by less than 0.01.`;
	else if (wonAndDown || lostAndUp) {
		ending = `Ratings follow the share of points, not who wins, so your rating went ${way}.`;
	} else {
		ending = `You did ${delta > 0 ? 'better' : 'less well'} than expected, so your rating went ${way}.`;
	}
	return `${opening} From the ratings before the match, OPEN expected about ${expected}%. ${ending}`;
}
