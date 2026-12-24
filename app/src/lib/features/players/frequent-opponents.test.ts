import { describe, expect, it } from 'vitest';
import {
	OPPONENTS_TITLE,
	compareQuery,
	opponentNote,
	opponentsIntro,
	opponentsUnlock
} from './frequent-opponents.js';
import { EMPTY, KIT, OPPONENTS, SPARSE, met } from './frequent-opponents-testing.js';
import { winLoss } from './partner-stats-testing.js';

// The words of "Opponents you meet most", with made-up players and records.

const [kit, oren, merged] = OPPONENTS.opponents;
const none = winLoss(0, 0, 0);
const singlesOnly = met(KIT, 'Kit Ashdown', { singles: winLoss(2, 1, 3), doubles: none });

describe('the words', () => {
	it('says how the matches split, and when you last met', () => {
		expect(opponentNote(kit)).toBe('3 in Doubles, 1 in Singles. Last met 8 Jun 2026.');
		expect(opponentNote(oren)).toBe('All in Doubles. Last met 30 Nov 2025.');
		expect(opponentNote(singlesOnly)).toBe('All in Singles. Last met 8 Jun 2026.');
	});

	it('says what the merged item is, with no split and no date', () => {
		expect(opponentNote(merged)).toBe(
			'Opponents whose accounts are no longer active, counted together.'
		);
	});

	it('offers a player to pick only when one can be picked', () => {
		expect(opponentsIntro([kit, merged])).toBe(
			'Singles and doubles are counted together. Pick a player to compare your record.'
		);
		expect(opponentsIntro([merged])).toBe('Singles and doubles are counted together.');
	});

	it('says what unlocks the list, with the numbers as sent', () => {
		expect(opponentsUnlock(EMPTY)).toEqual({
			text: 'No opponent to show yet.',
			unlock: 'An opponent shows here after 3 matches against them.'
		});
		expect(opponentsUnlock(SPARSE)).toEqual({
			text: 'No opponent to show yet.',
			unlock: 'Play 2 more matches against the opponent you have met most, and they show here.'
		});
		expect(opponentsUnlock({ ...SPARSE, needed: 1 }).unlock).toBe(
			'Play 1 more match against the opponent you have met most, and they show here.'
		);
	});

	it('judges nobody, and never says that you have not played', () => {
		const all = [
			OPPONENTS_TITLE,
			...OPPONENTS.opponents.map(opponentNote),
			opponentsIntro(OPPONENTS.opponents),
			...[EMPTY, SPARSE].flatMap((answer) => Object.values(opponentsUnlock(answer)))
		].join(' ');
		expect(all).not.toMatch(
			/rival|nemesis|tough|best|worst|beat|not played|haven't|mixed|men's|matches that count/i
		);
	});
});

describe('compareQuery', () => {
	it('keeps the picked format when you met in it', () => {
		expect(compareQuery(kit, 'doubles')).toBe('');
		expect(compareQuery(kit, 'singles')).toBe('?format=singles');
	});

	it('takes the other format when you never met in the picked one', () => {
		expect(compareQuery(oren, 'singles')).toBe('');
		expect(compareQuery(singlesOnly, 'doubles')).toBe('?format=singles');
	});
});
