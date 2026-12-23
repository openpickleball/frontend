import { describe, expect, it } from 'vitest';
import * as words from './text.js';

// The words for a rating until the pilot opens (frontend#911). `text-pilot.test.ts` has the others.
describe('the rating words before the pilot', () => {
	it('calls a rating a demonstration, with one explanation for every place', () => {
		const text = 'These numbers are for trying things out while the rating method is being built.';
		expect({ ...words }).toEqual({
			DEMONSTRATION_LABEL: 'Demonstration',
			DEMONSTRATION_TEXT: text,
			OWN_DEMONSTRATION_TEXT: text,
			RATING_KIND: 'demonstration',
			RATING_KIND_LABEL: 'Demonstration rating'
		});
	});
});
