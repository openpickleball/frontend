/** Find a player in Simple view (frontend#762): the page's own words. Made-up players only. */
import { describe, expect, it } from 'vitest';
import type { PlayerCode } from '#lib/domain/index.js';
import { MIN_SEARCH_LENGTH } from './search.js';
import {
	CODE_PARTIAL,
	SHORT_SEARCH,
	SIMPLE_CODE_NOT_FOUND,
	foundText,
	placeText
} from './simple-find-player.js';

const CODE = 'P-TEST-0001' as PlayerCode;

describe('the Simple search words', () => {
	it('asks for the shortest search the backend takes', () => {
		expect(MIN_SEARCH_LENGTH).toBe(3);
		expect(SHORT_SEARCH).toBe('Type at least 3 letters of a name, or the whole OPEN code.');
	});

	it('says what to try next when no player has the code', () => {
		expect(SIMPLE_CODE_NOT_FOUND).toBe(
			'No player has that OPEN code. Check the code, or search by name.'
		);
	});

	it('keeps the standard page hint for part of a code', () => {
		expect(CODE_PARTIAL).toBe('Enter the whole OPEN code, like P-XXXX-XXXX.');
	});

	it('counts the players found', () => {
		expect(foundText(1)).toBe('1 player found');
		expect(foundText(2)).toBe('2 players found');
		expect(foundText(10)).toBe('10 players found');
	});

	it('joins only the parts of the place the backend sent', () => {
		expect(
			placeText({ code: CODE, name: 'Ilse Brack', city: 'Plinthaven', region: 'Ostrevain' })
		).toBe('Plinthaven, Ostrevain');
		expect(placeText({ code: CODE, name: 'Ilse Brack', region: 'Ostrevain' })).toBe('Ostrevain');
		expect(placeText({ code: CODE, name: 'Ilse Brack', city: 'Plinthaven' })).toBe('Plinthaven');
		expect(placeText({ code: CODE, name: 'Ilse Brack' })).toBe('');
	});
});
