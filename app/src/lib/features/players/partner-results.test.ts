import { describe, expect, it } from 'vitest';
import {
	BEST_TITLE,
	OTHERS_TITLE,
	PARTNER_RESULTS_NOTE,
	groupPartners,
	partnerNote,
	showsPilotRating
} from './partner-results.js';
import { averaging, manyPartners, needing, partnersWith } from './partner-stats-testing.js';
import type { PartnershipResults } from './types.js';

// The words and the order of your results with each partner (frontend#800). Made-up players.

const noteOf = (results: PartnershipResults | null) =>
	partnerNote(partnersWith(results).partners[0]);

/** The names in each group, for partners with these results in the backend's order. */
function groups(...results: (PartnershipResults | null)[]) {
	const { best, others } = groupPartners(partnersWith(...results).partners);
	const numbers = (items: typeof best) =>
		items.map((item) => Number(item.partner.displayName.replace('Partner ', '')));
	return { best: numbers(best), others: numbers(others) };
}

describe('partnerNote', () => {
	it.each([
		[0.0321, '3.2 more points in every 100 than predicted, over 12 matches'],
		[-0.0309, '3.1 fewer points in every 100 than predicted, over 12 matches'],
		[0, 'About as many points as predicted, over 12 matches'],
		[0.0004, 'About as many points as predicted, over 12 matches'],
		[-0.0004, 'About as many points as predicted, over 12 matches']
	])('says an average of %d', (average, text) => {
		expect(noteOf(averaging(average))).toBe(text);
	});

	it('says how many more matches it takes, as sent', () => {
		expect(noteOf(needing(3))).toBe('3 more matches to compare your results');
		expect(noteOf(needing(1))).toBe('1 more match to compare your results');
	});

	it('is nothing for hidden partners, or without the field', () => {
		expect(noteOf(null)).toBeUndefined();
		expect(partnerNote(manyPartners(1).partners[0])).toBeUndefined();
	});
});

describe('groupPartners', () => {
	it('puts the averages above zero first, highest first, and the rest in the order sent', () => {
		expect(
			groups(averaging(-0.05), averaging(0.01), needing(2), averaging(0.04), averaging(-0.01), null)
		).toEqual({ best: [4, 2], others: [1, 3, 5, 6] });
	});

	it('takes at most 3, and leaves the next one in its place', () => {
		expect(
			groups(averaging(0.01), averaging(0.03), averaging(-0.2), averaging(0.02), averaging(0.04))
		).toEqual({ best: [5, 2, 4], others: [1, 3] });
	});

	it('keeps the order sent for equal averages', () => {
		expect(
			groups(averaging(0.02), averaging(0.03), averaging(0.02), averaging(0.02), averaging(0.02))
		).toEqual({ best: [2, 1, 3], others: [4, 5] });
	});

	it('counts an average that rounds to nothing as not above zero', () => {
		expect(groups(averaging(0.0004), averaging(0.0006))).toEqual({ best: [2], others: [1] });
	});

	it.each([
		['no average is above zero', [averaging(-0.01), averaging(0), needing(2), averaging(-0.3)]],
		['every partner is under the minimum', [needing(4), needing(1)]]
	])('has nobody in the first group when %s', (_, results) => {
		expect(groups(...results)).toEqual({ best: [], others: results.map((_, index) => index + 1) });
	});

	it('changes nothing without the field', () => {
		const { partners } = manyPartners(7);
		expect(groupPartners(partners)).toEqual({ best: [], others: partners });
	});

	it('holds every partner exactly once', () => {
		const { best, others } = groups(
			averaging(0.01),
			averaging(0.02),
			averaging(0.03),
			averaging(0.04),
			averaging(-0.02),
			needing(3),
			null
		);
		expect([...best, ...others].toSorted()).toEqual([1, 2, 3, 4, 5, 6, 7]);
	});
});

describe('showsPilotRating', () => {
	it('is true only with an average that is a demonstration', () => {
		const shows = (...results: (PartnershipResults | null)[]) =>
			showsPilotRating(partnersWith(...results).partners);
		expect(shows(needing(1), averaging(-0.02))).toBe(true);
		expect(shows(needing(1), null)).toBe(false);
		expect(shows({ ...averaging(0.02), demonstration: false })).toBe(false);
		expect(showsPilotRating(manyPartners(2).partners)).toBe(false);
	});
});

describe('the words', () => {
	it('judge nobody, promise nothing and give no reason for a match left out', () => {
		const all = [
			BEST_TITLE,
			OTHERS_TITLE,
			PARTNER_RESULTS_NOTE,
			...[averaging(0.03), averaging(-0.03), averaging(0), needing(3), needing(1)].map(noteOf)
		].join(' ');
		expect(all).not.toMatch(
			/worst|weak|blame|best partner|accura|trust|confiden|\bodds\b|\bbets?\b|\bbeat|OPEN rating|chance|because|inactive|deleted/i
		);
	});
});
