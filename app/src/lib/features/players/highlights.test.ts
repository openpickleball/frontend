import { describe, expect, it } from 'vitest';
import { EMPTY, FULL, SPARSE, gapsOf, matchesOf } from './highlights-testing.js';
import {
	bestWinRow,
	bestWinsNote,
	bestWinsSummary,
	bestWinsUnlock,
	gapName,
	gapRows,
	gapText,
	gapsCaption,
	gapsState,
	gapsSummary,
	gapsUnlock,
	hasBar,
	highlightsNote,
	nothingCompared,
	strongestFirst,
	upsetRow,
	upsetsLost,
	upsetsNote,
	upsetsSummary,
	upsetsUnlock
} from './highlights.js';

// The words of "Highlights" on your own Insights page (frontend#799). Made-up numbers.

const [match] = matchesOf('W', { winChance: 0.314, opponentRating: 4.117 });

describe('upsets', () => {
	it.each([
		[3, 2, 'You won 3 upsets, and 2 went to the other team.'],
		[1, 1, 'You won 1 upset, and 1 went to the other team.'],
		[1, 0, 'You won 1 upset.'],
		[4, 0, 'You won 4 upsets.'],
		[0, 1, '1 upset went to the other team.'],
		[0, 5, '5 upsets went to the other team.']
	])('won %i, the other team %i: %s', (wonCount, lostCount, text) => {
		const part = { ...FULL.upsets, wonCount, lostCount };
		expect(upsetsSummary(part, 'doubles')).toBe(text);
		expect(upsetsSummary(part, 'singles')).toBe(text.replace('team', 'player'));
	});

	it('names the other side for the format', () => {
		expect(upsetsLost('doubles')).toBe('Upsets for the other team');
		expect(upsetsLost('singles')).toBe('Upsets for the other player');
	});

	it.each([
		[0.314, '31.4%'],
		[0.3994, '39.9%'],
		[0.3996, 'just under 40%'],
		[0.6, 'just over 60%'],
		[0.6004, 'just over 60%'],
		[0.6006, '60.1%'],
		[0.68, '68.0%']
	])('a chance of %d is %s, so a row never contradicts what an upset is', (winChance, text) => {
		const one = { ...match, winChance };
		expect(upsetRow(one, 'doubles')).toBe(`9 Nov 2026 · Your team's chance was ${text}`);
		expect(upsetRow(one, 'singles')).toBe(`9 Nov 2026 · Your chance was ${text}`);
	});

	it('leaves out a chance that is not there', () => {
		expect(upsetRow({ ...match, winChance: null }, 'doubles')).toBe('9 Nov 2026');
	});

	it('says what an upset is, and what shows without one', () => {
		expect(upsetsNote(FULL)).toBe(
			'An upset is a match won by a team with less than a 40% chance, going by the ratings just before it.'
		);
		expect(upsetsNote({ ...FULL, format: 'singles' })).toBe(
			'An upset is a match won by a player with less than a 40% chance, going by the ratings just before it.'
		);
		expect(upsetsUnlock('singles')).toEqual({
			text: 'No upsets in your Singles matches yet.',
			unlock: 'The first one shows here.'
		});
	});
});

describe('best wins', () => {
	it('names teams in Doubles and players in Singles', () => {
		expect(bestWinsSummary('doubles')).toBe('Your wins against the highest-rated teams.');
		expect(bestWinsSummary('singles')).toBe('Your wins against the highest-rated players.');
		expect(bestWinRow(match, 'doubles')).toBe('9 Nov 2026 · Team rating 4.12');
		expect(bestWinRow(match, 'singles')).toBe('9 Nov 2026 · Rating 4.12');
		expect(bestWinsNote('doubles')).toBe(
			"Ratings are from just before each match. In doubles, a team's rating is the average of its two players'."
		);
		expect(bestWinsNote('singles')).toBe('Ratings are from just before each match.');
	});

	it('says how many wins there are and how many more it takes, as sent', () => {
		expect(bestWinsUnlock(SPARSE.bestWins, 'doubles')).toEqual({
			text: 'You have 2 Doubles wins we can compare.',
			unlock: 'Your best wins show here after 1 more.'
		});
		expect(bestWinsUnlock({ ...SPARSE.bestWins, winsCount: 1, needed: 7 }, 'singles')).toEqual({
			text: 'You have 1 Singles win we can compare.',
			unlock: 'Your best wins show here after 7 more.'
		});
		expect(bestWinsUnlock({ ...EMPTY.bestWins, minimum: 4 }, 'singles')).toEqual({
			text: 'You have no Singles wins we can compare yet.',
			unlock: 'Your best wins show here after 4.'
		});
	});
});

describe('results by opponent strength', () => {
	it('names each group from its ends as sent, strongest opponents first', () => {
		expect(strongestFirst(FULL).map(gapName)).toEqual([
			'0.3 or more above',
			'0.1 to 0.3 above',
			'Within 0.1',
			'0.1 to 0.3 below',
			'0.3 or more below'
		]);
		const other = { ...gapsOf()[4], gapFrom: 0.25 };
		expect(gapName(other)).toBe('0.25 or more above');
	});

	const only = (name: string) => ({
		...FULL,
		ratingGaps: gapsOf({
			[name]: { state: 'ready', needed: 0, matchesCount: 9, won: 3, lost: 5, share: 0.375 }
		})
	});

	it.each([
		['much_higher', 'rated 0.3 or more above yours', 'rated 0.3 or more above you'],
		['higher', 'rated 0.1 to 0.3 above yours', 'rated 0.1 to 0.3 above you'],
		['even', 'rated within 0.1 of yours', 'rated within 0.1 of you'],
		['lower', 'rated 0.1 to 0.3 below yours', 'rated 0.1 to 0.3 below you'],
		['much_lower', 'rated 0.3 or more below yours', 'rated 0.3 or more below you']
	])('sums up %s', (name, doubles, singles) => {
		expect(gapsSummary(only(name))).toBe(
			`Against teams ${doubles}, your team won 3 of 8 matches with a winner (37.5%).`
		);
		expect(gapsSummary({ ...only(name), format: 'singles' })).toBe(
			`Against players ${singles}, you won 3 of 8 matches with a winner (37.5%).`
		);
	});

	it('sums up the strongest group with a share, printed as sent', () => {
		expect(gapsSummary(FULL)).toBe(
			'Against teams rated 0.3 or more above yours, your team won 3 of 8 matches with a winner (41.0%).'
		);
	});

	it('has a bar only for a group that is ready and has a share', () => {
		expect(strongestFirst(FULL).map(hasBar)).toEqual([true, true, false, false, false]);
		const [group] = gapsOf({ much_lower: { state: 'sparse', share: 0.5 } });
		expect(hasBar(group)).toBe(false);
	});

	it('says the rest in words', () => {
		expect(strongestFirst(FULL).slice(2).map(gapText)).toEqual([
			'No matches yet.',
			'Won 2, lost 1. 2 more matches to show a bar.',
			'5 matches, none with a winner.'
		]);
		expect(gapText({ ...gapsOf()[0], state: 'sparse', needed: 1, won: 0, lost: 4 })).toBe(
			'Won 0, lost 4. 1 more match to show a bar.'
		);
	});

	it('is full with a share, and says what is missing without one', () => {
		expect([FULL, SPARSE].map(gapsState)).toEqual(['full', 'sparse']);
		expect(gapsUnlock(SPARSE)).toEqual({
			text: 'You have 4 Doubles matches we can compare.',
			unlock: 'A group gets a bar after 5 matches in it.'
		});
		expect(gapsUnlock({ ...SPARSE, format: 'singles', matchesCompared: 1 }).text).toBe(
			'You have 1 Singles match we can compare.'
		);
	});

	it('lists every group in the table, with a dash for no share', () => {
		expect(gapsCaption('singles')).toBe('Your Singles results by opponent strength');
		expect(gapRows(FULL).map((row) => row.cells)).toEqual([
			['0.3 or more above', '9', '3', '5', '41.0%'],
			['0.1 to 0.3 above', '6', '4', '2', '50.0%'],
			['Within 0.1', '0', '0', '0', '-'],
			['0.1 to 0.3 below', '3', '2', '1', '-'],
			['0.3 or more below', '5', '0', '0', '-']
		]);
	});
});

describe('the whole section', () => {
	it.each([
		[3, 'None of your Doubles matches can be compared right now.'],
		[0, 'You have no Doubles matches that count yet.']
	])('with nothing compared and %i left out says: %s', (matchesLeftOut, text) => {
		expect(nothingCompared({ ...EMPTY, matchesLeftOut })).toBe(text);
	});

	it.each([
		[0, ''],
		[1, " 1 more match that counts isn't compared."],
		[2, " 2 more matches that count aren't compared."]
	])('counts %i matches left out, with no reason', (matchesLeftOut, more) => {
		expect(highlightsNote({ ...FULL, matchesLeftOut })).toBe(
			`These values can change when ratings are recalculated.${more}`
		);
	});
});
