import { describe, expect, it } from 'vitest';
import { LEVEL_MEANINGS, RATING_TERMS } from './ratings.js';

// Simple Home says what each reliability level means in one sentence (frontend#759). The info
// popover says the same in its reliability term, so the two must not drift apart.
describe('LEVEL_MEANINGS', () => {
	it('has one plain sentence per level', () => {
		expect(LEVEL_MEANINGS).toEqual({
			new: 'Only a few matches so far.',
			building: 'More matches, still settling.',
			reliable:
				'Settled, with enough matches from a tournament, a league or verified recreational play.'
		});
	});

	it('says what the reliability term says for each level', () => {
		const text = RATING_TERMS.reliability.text;
		for (const [word, meaning] of [
			['New', LEVEL_MEANINGS.new],
			['Building', LEVEL_MEANINGS.building],
			['Reliable', LEVEL_MEANINGS.reliable]
		]) {
			expect(text).toContain(`${word}: ${meaning.charAt(0).toLowerCase()}${meaning.slice(1)}`);
		}
	});
});
