/**
 * The words and the order of your results with each partner on your own Partners page
 * (frontend#800): how many of the points your team won together, against what the ratings
 * predicted. Every average is the backend's, only rounded and written as points in every 100.
 */
import { differenceThan } from './performance.js';
import type { PartnerRecord } from './types.js';

export const BEST_TITLE = 'Best results together';
export const OTHERS_TITLE = 'Your other partners';
export const PARTNER_RESULTS_NOTE =
	"This compares the points your team won with what the ratings predicted. It's about your results as a team and doesn't rate you or your partner. Some matches can't be compared, and these values can change when ratings are recalculated.";

/** Partners in the first group, at most. */
const MOST_BEST = 3;

const matchWord = (count: number) => (count === 1 ? 'match' : 'matches');

/** The line on a partner's row. None for the item of hidden partners, or without the field. */
export function partnerNote({ versusExpected }: PartnerRecord): string | undefined {
	if (!versusExpected) return undefined;
	const { averageDifference, matchesCompared, needed } = versusExpected;
	if (averageDifference === null) {
		return `${needed} more ${matchWord(needed)} to compare your results`;
	}
	const than = differenceThan(averageDifference);
	return `${than ? `${than} predicted` : 'About as many points as predicted'}, over ${matchesCompared} ${matchWord(matchesCompared)}`;
}

/** The average when it is above zero once rounded, else 0. */
function above({ versusExpected }: PartnerRecord): number {
	const average = versusExpected?.averageDifference ?? 0;
	return average > 0 && differenceThan(average) ? average : 0;
}

/**
 * The partners with the highest averages above zero, highest first, then everyone else in the
 * order sent, never by value: so nobody stands out as the lowest. Nobody is in both.
 */
export function groupPartners(partners: readonly PartnerRecord[]) {
	const best = partners
		.filter((item) => above(item) > 0)
		.toSorted((a, b) => above(b) - above(a))
		.slice(0, MOST_BEST);
	return { best, others: partners.filter((item) => !best.includes(item)) };
}

/** Whether one of these partners has an average that rests on demonstration ratings. */
export const showsPilotRating = (partners: readonly PartnerRecord[]): boolean =>
	partners.some(
		({ versusExpected }) =>
			versusExpected?.demonstration && versusExpected.averageDifference !== null
	);
