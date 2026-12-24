import { describe, expect, it, vi } from 'vitest';
import * as words from './text.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

// The words for a rating once the pilot is open (frontend#911), written out in full.
describe('the rating words with the pilot open', () => {
	it('calls a rating a pilot rating, and says "your" only in the own explanation', () => {
		expect({ ...words }).toEqual({
			DEMONSTRATION_LABEL: 'Pilot rating',
			DEMONSTRATION_TEXT:
				'Pilot ratings are calculated from real matches. Every match that counts helps build and improve OPEN, and confirmed matches will count when official ratings launch. These numbers may change as we refine the system.',
			OWN_DEMONSTRATION_TEXT:
				'Your pilot rating is calculated from your real matches. Every match that counts helps build and improve OPEN, and your confirmed matches will count when official ratings launch. Your number may change as we refine the system.',
			RATING_KIND: 'pilot',
			RATING_KIND_LABEL: 'Pilot rating'
		});
	});
});
