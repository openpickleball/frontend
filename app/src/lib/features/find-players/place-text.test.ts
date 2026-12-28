import { describe, expect, it } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import {
	checkCity,
	checkName,
	countText,
	noneFound,
	placeName,
	resultsTitle
} from './place-text.js';

const AUSTIN = { region: 'Texas', city: 'Austin', q: '' };
const TEXAS = { region: 'Texas', city: '', q: '' };

describe('the checks before a search by place', () => {
	it('needs a city from the list', () => {
		for (const text of ['', 'Austin']) {
			expect(checkCity({ text, chosen: null })).toBe('Choose a city from the list.');
		}
		expect(checkCity({ text: 'x', chosen: { city: 'Austin', region: 'Texas' } })).toBe('');
	});

	it('takes a place that is a region alone, as an account may hold', () => {
		expect(checkCity({ text: 'Texas', chosen: { city: '', region: 'Texas' } })).toBe('');
	});

	it('refuses a city with no region', () => {
		expect(checkCity({ text: 'Berlin, Germany', chosen: { city: 'Berlin', region: '' } })).toBe(
			"We can't search this city, because the list gives no region for it. Choose another city."
		);
	});

	it('takes no name, or 3 letters and more', () => {
		for (const name of ['', '  ', 'Kit', 'Jo3', 'P Smith', 'P-J Harvey', 'Kimberly', '李小龙']) {
			expect(checkName(name), name).toBe('');
		}
		for (const name of ['K', 'Jo', ' ki ']) {
			expect(checkName(name), name).toBe('Type at least 3 letters of a name, or leave it empty.');
		}
	});

	it('sends an OPEN Code, whole or part, to the other search', () => {
		const { code } = PLAYERS[0];
		const typed = [code, code.toLowerCase(), code.replaceAll('-', ''), 'P-7K3M', 'P-', '7K'];
		for (const name of typed) {
			expect(checkName(name), name).toBe(
				'To find a player by OPEN Code, search by name or OPEN Code.'
			);
		}
	});
});

describe('the words of a search by place', () => {
	it('names the place and the name searched', () => {
		expect(placeName(AUSTIN)).toBe('Austin, Texas');
		expect(resultsTitle(AUSTIN)).toBe('Players in Austin, Texas');
		expect(resultsTitle({ ...TEXAS, q: 'kit' })).toBe('Players in Texas · kit');
	});

	it('gives a count, and never one that reads as a total while more follow', () => {
		expect(countText(1, false)).toBe('1 player found');
		expect(countText(3, false)).toBe('3 players found');
		expect(countText(20, true)).toBe('First 20 players');
	});

	it('says what to try when nobody is found', () => {
		expect(noneFound(AUSTIN)).toBe(
			'No players found for Austin, Texas. Try all of Texas, or another place.'
		);
		expect(noneFound(TEXAS)).toBe('No players found for Texas. Try another place.');
		expect(noneFound({ ...TEXAS, q: 'kit' })).toBe(
			'No players found for that name in Texas. Check the spelling, or leave the name empty.'
		);
	});
});
