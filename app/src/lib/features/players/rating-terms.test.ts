import { describe, expect, it } from 'vitest';
import { nextStepText, ratingTerms } from './ratings.js';
import { ratingWithPath } from './reliability-path-testing.js';
import type { Rating } from './types.js';

// What the ratings info popover says about one format. The Privacy Policy says a player sees, with
// each rating, how many matches they played and when they last played. Made-up numbers.

function doubles(more: Partial<Rating>): string | undefined {
	const terms = ratingTerms([
		{
			format: 'doubles',
			value: 3.51,
			reliability: 80,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: null,
			lastPlayed: null,
			percentile: null,
			...more
		}
	]);
	return terms.find((one) => one.term === 'Doubles')?.text;
}

describe('ratingTerms: the match count of a format', () => {
	it('says "1 match" for one', () => {
		expect(doubles({ matchesPlayed: 1, lastPlayed: '2026-11-03' })).toBe(
			'1 match. Last played 3 Nov 2026.'
		);
	});

	it('shows with nothing else', () => {
		expect(doubles({ matchesPlayed: 31 })).toBe('31 matches.');
	});

	it('is left out when the backend sent none', () => {
		expect(doubles({ lastPlayed: '2026-11-03' })).toBe('Last played 3 Nov 2026.');
		expect(doubles({})).toBeUndefined();
	});
});

describe('ratingTerms: what reliability means, and the link to how it is calculated', () => {
	const ONE: Rating[] = [
		{
			format: 'doubles',
			value: 3.51,
			reliability: 80,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: 31,
			lastPlayed: null,
			percentile: null
		}
	];

	it('puts the four reliability terms first, then the formats', () => {
		expect(ratingTerms(ONE).map((one) => one.term)).toEqual([
			'Reliability',
			'What raises reliability',
			'What lowers reliability',
			'What reliability is not',
			'Doubles'
		]);
	});

	it('links "What reliability is not" to the docs at the engine version it was given', () => {
		const terms = ratingTerms(ONE, '1.0.0');
		expect(terms.find((one) => one.term === 'What reliability is not')?.link).toEqual({
			href: 'https://github.com/openpickleball/engine/blob/v1.0.0/docs/model.md#reliability',
			text: 'See exactly how it is calculated'
		});
		expect(terms.filter((one) => one.link)).toHaveLength(1);
	});

	it('has no link without a version, or with one that is not plain', () => {
		for (const version of [undefined, null, 'main']) {
			expect(ratingTerms(ONE, version).some((one) => one.link)).toBe(false);
		}
	});
});

describe('nextStepText', () => {
	const NOTE =
		'This is an estimate for league matches, best of 3 games to 11. Other matches can count for more or less.';

	it('gives both counts, the verified matches and what it assumes', () => {
		expect(nextStepText(ratingWithPath())).toBe(
			`About 8 more matches with new partners and opponents to reach Reliable, or about 15 with the same people. Of those, at least 3 must be from a tournament, a league or verified recreational play. ${NOTE}`
		);
	});

	it('says only "new opponents" for Singles', () => {
		expect(
			nextStepText(ratingWithPath({ newContacts: 10, sameContacts: 19 }, { format: 'singles' }))
		).toBe(
			`About 10 more matches with new opponents to reach Reliable, or about 19 with the same people. Of those, at least 3 must be from a tournament, a league or verified recreational play. ${NOTE}`
		);
	});

	it('says "1 more match" for one', () => {
		expect(
			nextStepText(ratingWithPath({ newContacts: 1, sameContacts: 2, verifiedNeeded: 0 }))
		).toBe(
			`About 1 more match with new partners and opponents to reach Reliable, or about 2 with the same people. ${NOTE}`
		);
		expect(
			nextStepText(ratingWithPath({ newContacts: null, sameContacts: 1, verifiedNeeded: 0 }))
		).toBe(`About 1 more match with the same people to reach Reliable. ${NOTE}`);
	});

	// 0 on a rating that is not Reliable says nothing, so it counts as none.
	it.each([null, 0])('gives only the new contacts count when the other is %s', (sameContacts) => {
		expect(nextStepText(ratingWithPath({ sameContacts }))).toBe(
			`About 8 more matches with new partners and opponents to reach Reliable. Of those, at least 3 must be from a tournament, a league or verified recreational play. ${NOTE}`
		);
	});

	it.each([null, 0])('gives only the same contacts count when the other is %s', (newContacts) => {
		expect(nextStepText(ratingWithPath({ newContacts }))).toBe(
			`About 15 more matches with the same people to reach Reliable. Of those, at least 3 must be from a tournament, a league or verified recreational play. ${NOTE}`
		);
	});

	it('leaves the verified matches out when none are needed', () => {
		expect(nextStepText(ratingWithPath({ verifiedNeeded: 0 }))).toBe(
			`About 8 more matches with new partners and opponents to reach Reliable, or about 15 with the same people. ${NOTE}`
		);
	});

	it('takes the kind of match, the games and the points from the assumed match', () => {
		const said = (assumedMatch: { type: 'tournament' | 'rec_verified' | 'self_reported' }) =>
			nextStepText(
				ratingWithPath({ assumedMatch: { ...assumedMatch, bestOf: 5, gameTarget: 15 } })
			);
		expect(said({ type: 'tournament' })).toContain(
			'This is an estimate for tournament matches, best of 5 games to 15.'
		);
		expect(said({ type: 'rec_verified' })).toContain(
			'This is an estimate for verified recreational matches, best of 5 games to 15.'
		);
		expect(said({ type: 'self_reported' })).toContain(
			'This is an estimate for self-reported matches, best of 5 games to 15.'
		);
		expect(
			nextStepText(ratingWithPath({ assumedMatch: { type: 'league', bestOf: 1, gameTarget: 11 } }))
		).toContain('This is an estimate for league matches, best of 1 game to 11.');
	});

	it.each([null, 0])('gives only the verified matches when both counts are %s', (count) => {
		const both = { newContacts: count, sameContacts: count };
		expect(nextStepText(ratingWithPath(both))).toBe(
			'At least 3 more matches from a tournament, a league or verified recreational play to reach Reliable.'
		);
		expect(nextStepText(ratingWithPath({ ...both, verifiedNeeded: 1 }))).toBe(
			'At least 1 more match from a tournament, a league or verified recreational play to reach Reliable.'
		);
	});

	it('is null when there is nothing to say', () => {
		expect(nextStepText(ratingWithPath({}, { reliabilityPath: null }))).toBeNull();
		expect(nextStepText(ratingWithPath({}, { reliabilityPath: undefined }))).toBeNull();
		expect(nextStepText(ratingWithPath({}, { reliabilityLevel: 'reliable' }))).toBeNull();
		expect(
			nextStepText(
				ratingWithPath({ connectivityCapped: true, newContacts: null, sameContacts: null })
			)
		).toBeNull();
		expect(
			nextStepText(ratingWithPath({ newContacts: null, sameContacts: null, verifiedNeeded: 0 }))
		).toBeNull();
	});
});

describe('ratingTerms: the next step', () => {
	const names = (ratings: Rating[], yours?: boolean) =>
		ratingTerms(ratings, null, yours)
			.map((one) => one.term)
			.slice(4);
	const doubles = ratingWithPath();
	const singles = ratingWithPath({}, { format: 'singles' });

	it('comes right after its own format, for your own ratings', () => {
		expect(names([doubles, singles], true)).toEqual([
			'Doubles',
			'Next step for Doubles',
			'Singles',
			'Next step for Singles'
		]);
		expect(ratingTerms([doubles], null, true).at(-1)?.text).toBe(nextStepText(doubles));
	});

	it("takes the format's place when the format has no term", () => {
		const bare = { ...doubles, matchesPlayed: null, lastPlayed: null };
		expect(names([bare, singles], true)).toEqual([
			'Next step for Doubles',
			'Singles',
			'Next step for Singles'
		]);
	});

	it('is left out for a rating with none', () => {
		expect(names([{ ...doubles, reliabilityLevel: 'reliable' }, singles], true)).toEqual([
			'Doubles',
			'Singles',
			'Next step for Singles'
		]);
	});

	it('never shows for ratings that are not known to be yours', () => {
		expect(names([doubles, singles], false)).toEqual(['Doubles', 'Singles']);
		expect(names([doubles, singles])).toEqual(['Doubles', 'Singles']);
	});
});
