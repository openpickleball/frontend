import { describe, expect, it } from 'vitest';
import {
	STANDING_COLUMNS,
	STANDING_TITLE,
	rankingsQuery,
	standingCaption,
	standingRows,
	standingSummary
} from './player-standing.js';

// Where you stand (frontend#366): the words are written from the percentile as the backend sent
// it, never worked out here. Made-up numbers.

describe('standingSummary', () => {
	it('names the picked format in lowercase and prints the percentile as sent', () => {
		expect(standingSummary('doubles', 64)).toBe(
			'Your doubles rating is higher than 64% of ranked players.'
		);
		expect(standingSummary('singles', 7)).toBe(
			'Your singles rating is higher than 7% of ranked players.'
		);
	});

	it('keeps 0 and 100 as sent', () => {
		expect(standingSummary('doubles', 0)).toBe(
			'Your doubles rating is higher than 0% of ranked players.'
		);
		expect(standingSummary('doubles', 100)).toBe(
			'Your doubles rating is higher than 100% of ranked players.'
		);
	});
});

describe('the table', () => {
	it('has a Format column and a Higher than column, lined up at the end', () => {
		expect(STANDING_COLUMNS).toEqual([
			{ key: 'format', label: 'Format' },
			{ key: 'higher', label: 'Higher than', align: 'end' }
		]);
	});

	it('has one row: the format name and the percentile as sent', () => {
		expect(standingRows('doubles', 64)).toEqual([{ key: 'doubles', cells: ['Doubles', '64%'] }]);
		expect(standingRows('singles', 0)).toEqual([{ key: 'singles', cells: ['Singles', '0%'] }]);
	});

	it('has a caption that names the format', () => {
		expect(standingCaption('doubles')).toBe('Your doubles rating against ranked players');
		expect(standingCaption('singles')).toBe('Your singles rating against ranked players');
	});
});

describe('the section', () => {
	it('is titled Where you stand', () => {
		expect(STANDING_TITLE).toBe('Where you stand');
	});

	it('links to the rankings in the picked format, at the address the Players page keeps', () => {
		// Doubles is the Players page's default, which it leaves out of the address.
		expect(rankingsQuery('doubles')).toBe('');
		expect(rankingsQuery('singles')).toBe('?format=singles');
	});
});
