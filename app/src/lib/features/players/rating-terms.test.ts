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
