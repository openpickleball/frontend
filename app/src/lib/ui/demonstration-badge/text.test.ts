import { describe, expect, it } from 'vitest';
import { DEMONSTRATION_TEXT } from './text.js';

// The badge's popover and Simple Home's notice say the same sentence (frontend#759).
describe('DEMONSTRATION_TEXT', () => {
	it('is the Demonstration sentence', () => {
		expect(DEMONSTRATION_TEXT).toBe(
			'These numbers are for trying things out while the rating method is being built.'
		);
	});
});
