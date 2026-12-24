import { describe, expect, it } from 'vitest';
import {
	monthQuery,
	monthRatings,
	monthRatingsTitle,
	monthTiles,
	monthTitle,
	monthUnlock,
	parseRecapMonth,
	recapMonths,
	monthName
} from './month-recap.js';
import { monthOf, ratingOf, sparseMonthOf, storedOf } from './season-recap-testing.js';

// Made-up counts, ratings and names. `NOW` is the month under way in every test that needs one.
const NOW = '2026-12';

describe('the months', () => {
	it('go from this month back to January of last year, by the calendar of the device', () => {
		const months = recapMonths(new Date(2026, 11, 31, 23, 59));
		expect(months).toHaveLength(24);
		expect(months.slice(0, 2)).toEqual(['2026-12', '2026-11']);
		expect(months.slice(11, 13)).toEqual(['2026-01', '2025-12']);
		expect(months.at(-1)).toBe('2025-01');
	});

	it('have December of last year right after this month in January', () => {
		const months = recapMonths(new Date(2027, 0, 1, 0, 0));
		expect(months).toHaveLength(13);
		expect(months.slice(0, 2)).toEqual(['2027-01', '2026-12']);
		expect(months.at(-1)).toBe('2026-01');
	});

	it.each([
		['2026-09', '2026-09'],
		['2025-01', '2025-01'],
		[null, NOW],
		['', NOW],
		['2024-12', NOW],
		['2027-01', NOW],
		['2026-9', NOW],
		['2026-13', NOW],
		['2026', NOW],
		['soon', NOW]
	])('read %j from the address as %s', (raw, month) => {
		expect(parseRecapMonth(raw, recapMonths(new Date(2026, 11, 12)))).toBe(month);
	});

	it('go in the address before the format', () => {
		expect(monthQuery('2026-09', '')).toBe('?month=2026-09');
		expect(monthQuery('2026-09', '?format=singles')).toBe('?month=2026-09&format=singles');
	});

	it('are named with their year, and name the sections', () => {
		expect(monthName('2026-01')).toBe('January 2026');
		expect(monthTitle('2026-12', NOW)).toBe('Your December 2026 so far');
		expect(monthTitle('2026-11', NOW)).toBe('Your November 2026');
		expect(monthTitle('2025-12', NOW)).toBe('Your December 2025');
		expect(monthRatingsTitle('2026-09')).toBe('Your ratings in September 2026');
	});
});

describe('the figures of a month', () => {
	const cards = (...args: Parameters<typeof monthTiles>) =>
		monthTiles(...args).map(({ card }) => ({
			title: card!.title,
			file: card!.fileName,
			text: card!.text,
			picture: card!.spec(null).description
		}));

	it('have a tile and a card each, "so far" for the month under way', () => {
		const recap = monthOf({ month: 12 });
		expect(monthTiles(recap, NOW).map((tile) => `${tile.figure} ${tile.caption}`)).toEqual([
			'9 matches played',
			'7 days played',
			'4 wins in your best run',
			'3 of 5 close games won',
			'4 of 6 doubles matches with your most frequent partner'
		]);
		expect(cards(recap, NOW)).toEqual([
			{
				title: 'Share your matches played',
				file: 'open-2026-12-matches-played.png',
				text: 'I played 9 matches on OPEN in December 2026 so far.',
				picture: 'December 2026 so far. 9 matches played. openpb.org'
			},
			{
				title: 'Share your days played',
				file: 'open-2026-12-days-played.png',
				text: 'My matches on OPEN in December 2026 so far were on 7 days.',
				picture: 'December 2026 so far. 7 days played. openpb.org'
			},
			{
				title: 'Share your best run',
				file: 'open-2026-12-best-run.png',
				text: 'My best run on OPEN in December 2026 so far is 4 wins in a row.',
				picture: 'Best run · December 2026 so far. 4 wins in a row. openpb.org'
			},
			{
				title: 'Share your close games',
				file: 'open-2026-12-close-games.png',
				text: 'I won 3 of 5 close games on OPEN in December 2026 so far.',
				picture: 'December 2026 so far. 3 of 5 close games won. openpb.org'
			},
			{
				title: 'Share your partner matches',
				file: 'open-2026-12-partner-matches.png',
				text: 'I played 4 of my 6 doubles matches on OPEN in December 2026 so far with my most frequent partner.',
				picture:
					'December 2026 so far. 4 of 6 doubles matches with your most frequent partner. openpb.org'
			}
		]);
	});

	it('say a month that is over without "so far", also this month of last year', () => {
		const said = JSON.stringify(cards(monthOf(), NOW));
		expect(said).toContain('open-2026-09-best-run.png');
		expect(said).toContain('Best run · September 2026. 4 wins');
		expect(said).not.toContain('so far');
		expect(JSON.stringify(cards(monthOf({ year: 2025, month: 12 }), NOW))).not.toContain('so far');
	});

	it('have no event to show on a card', () => {
		for (const { card } of monthTiles(monthOf(), NOW)) expect(card!.event).toBeUndefined();
	});
});

describe('the ratings of a month', () => {
	it('are labelled by the month alone, and the card says the year', () => {
		const [doubles, singles] = monthRatings(monthOf(), NOW);
		expect(doubles.ratings).toEqual([
			{ label: 'Before September', rating: '3.30', level: 'building' },
			{ label: 'Latest in September', rating: '3.41', level: 'reliable' }
		]);
		expect(singles.ratings.map(({ label }) => label)).toEqual(['Latest in September']);
		const { card } = doubles;
		expect(card.title).toBe('Share your Doubles rating in September 2026');
		expect(card.fileName).toBe('open-2026-09-doubles-rating.png');
		expect(card.text).toBe(
			'My Doubles rating on OPEN in September 2026. It is a demonstration rating.'
		);
		expect(card.spec(null)).toMatchObject({
			format: 'Doubles · September 2026',
			pill: 'Demonstration rating',
			description:
				'Doubles rating, September 2026. Before September: 3.30, Reliability: Building. Latest in September: 3.41, Reliability: Reliable. Demonstration rating. openpb.org'
		});
	});

	it('call the first rating of the month that, and say "so far" in the text only', () => {
		const recap = monthOf({
			month: 12,
			ratings: [ratingOf('doubles', { firstRated: true, before: storedOf(3.3, 'new') })]
		});
		const [one] = monthRatings(recap, NOW);
		expect(one.ratings.map(({ label }) => label)).toEqual([
			'First in December',
			'Latest in December'
		]);
		expect(one.card.text).toContain('in December 2026 so far.');
		expect(one.card.title + one.card.spec(null).description).not.toContain('so far');
	});
});

describe('monthUnlock', () => {
	it.each([
		[
			0,
			'You have no matches that count in December 2026 yet.',
			'Your recap shows here after 3 matches.'
		],
		[2, 'OPEN has 2 matches for your December 2026 recap so far.', 'Play 1 more to see it.']
	])('says what there is this month, after %i', (played, text, unlock) => {
		expect(monthUnlock(sparseMonthOf(played, { month: 12 }), NOW)).toEqual({ text, unlock });
	});

	it.each([
		[0, 'You have no matches that count in September 2026.'],
		[1, 'OPEN has 1 match for your September 2026 recap.']
	])('says what there was in an earlier month, after %i', (played, text) => {
		expect(monthUnlock(sparseMonthOf(played), NOW)).toEqual({
			text,
			unlock: 'A recap needs 3 matches.'
		});
	});
});
