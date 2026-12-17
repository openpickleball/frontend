import { describe, expect, it } from 'vitest';
import { ratingTerms } from './ratings.js';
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
			importedReliability: null,
			established: true,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: null,
			lastPlayed: null,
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
			importedReliability: 30,
			established: true,
			demonstration: true,
			updatedAt: '2026-11-15T09:00:00Z',
			matchesPlayed: 31,
			lastPlayed: null
		}
	];

	it('puts the four reliability terms first, then the external one, then the formats', () => {
		expect(ratingTerms(ONE).map((one) => one.term)).toEqual([
			'Reliability',
			'What raises reliability',
			'What lowers reliability',
			'What reliability is not',
			'Reliability from an external rating',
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
