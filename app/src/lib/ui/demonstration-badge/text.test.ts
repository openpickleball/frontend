import { describe, expect, it } from 'vitest';
import * as words from './text.js';

// The words for a rating (frontend#911), written out in full.
describe('the rating words', () => {
	it('calls a rating a pilot rating, and says "your" only in the own explanation', () => {
		expect({ ...words }).toEqual({
			DEMONSTRATION_LABEL: 'Pilot rating',
			DEMONSTRATION_TEXT:
				'Pilot ratings are calculated from match results. They are for testing, and they may change as we refine the system. Every match that counts helps build and improve OPEN.',
			OWN_DEMONSTRATION_TEXT:
				'Your pilot rating is calculated from your match results. It is for testing, and it may change as we refine the system. Every match that counts helps build and improve OPEN.',
			RATING_KIND: 'pilot',
			RATING_KIND_LABEL: 'Pilot rating'
		});
	});
});
