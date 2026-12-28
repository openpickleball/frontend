import { describe, expect, it } from 'vitest';
import { ESTIMATE_HINT, ESTIMATE_LABEL } from '#lib/domain/index.js';
import * as copy from './estimate-copy.js';

describe("the words about a player's own estimate", () => {
	it('are the ones agreed for it', () => {
		expect({ ...copy }).toEqual({
			ESTIMATE_TITLE: 'Your estimated rating',
			ESTIMATE_LINE: 'Your own guess from when you joined, not a rating. Only you can see it.',
			REMOVE_ESTIMATE_ABOUT: 'your estimated rating',
			REMOVE_ESTIMATE_TITLE: 'Remove your estimated rating?',
			REMOVE_ESTIMATE_TEXT: "You can't give it again. Removing it doesn't change your rating.",
			ESTIMATE_REMOVED: 'Estimated rating removed'
		});
	});

	it('never call it an OPEN, official or pilot rating, or promise a use of it', () => {
		for (const text of [ESTIMATE_LABEL, ESTIMATE_HINT, ...Object.values(copy)]) {
			expect(text).not.toMatch(/\bOPEN\b|official|pilot|starting|external|accura|trust/i);
		}
	});
});
