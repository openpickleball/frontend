import { describe, expect, it } from 'vitest';
import {
	RECAP_NOTE,
	parseRecapYear,
	recapQuery,
	recapRatings,
	recapTiles,
	recapTitle,
	recapUnlock,
	recapYears
} from './season-recap.js';
import { ratingOf, recapOf, sparseOf, storedOf } from './season-recap-testing.js';

// Made-up counts, ratings and names. `NOW` is the year under way in every test that needs one.
const NOW = 2026;

describe('the years', () => {
	it('are this year, then last year, by the calendar of the device', () => {
		expect(recapYears(new Date(2026, 0, 1, 0, 0))).toEqual([2026, 2025]);
		expect(recapYears(new Date(2026, 11, 31, 23, 59))).toEqual([2026, 2025]);
		expect(recapYears(new Date(2027, 0, 1, 0, 0))).toEqual([2027, 2026]);
	});

	it.each([
		['2026', 2026],
		['2025', 2025],
		[null, 2026],
		['', 2026],
		['2024', 2026],
		['2027', 2026],
		['2025.0', 2026],
		[' 2025', 2026],
		['soon', 2026]
	])('read %j from the address as %i', (raw, year) => {
		expect(parseRecapYear(raw, [2026, 2025])).toBe(year);
	});

	it('go in the address before the format', () => {
		expect(recapQuery(2025, '')).toBe('?year=2025');
		expect(recapQuery(2026, '?format=singles')).toBe('?year=2026&format=singles');
	});

	it('name the section, "so far" for the one under way', () => {
		expect(recapTitle(2026, NOW)).toBe('Your 2026 so far');
		expect(recapTitle(2025, NOW)).toBe('Your 2025');
	});
});

/** The page's figures and captions, and which have a card. */
const words = (...args: Parameters<typeof recapTiles>) =>
	recapTiles(...args).map((tile) => [tile.figure, tile.caption, tile.card !== null]);

describe('recapTiles', () => {
	it('has a tile and a card for each count, as sent', () => {
		expect(words(recapOf(), NOW)).toEqual([
			['23', 'matches played', true],
			['18', 'days played', true],
			['5', 'wins in your best run', true],
			['5 of 8', 'close games won', true],
			['12 of 20', 'doubles matches with your most frequent partner', true]
		]);
	});

	it('leaves out a best run with no win, close games with none, and no partner', () => {
		expect(
			words(recapOf({ bestWinStreak: 0, closeGames: { won: 0, lost: 0 }, partner: null }), NOW)
		).toEqual([
			['23', 'matches played', true],
			['18', 'days played', true]
		]);
	});

	it('takes the singular for a count of 1', () => {
		expect(
			words(
				recapOf({
					matchesPlayed: 1,
					daysPlayed: 1,
					bestWinStreak: 1,
					closeGames: { won: 1, lost: 0 },
					partner: { matchesTogether: 1, doublesMatches: 1 }
				}),
				NOW
			).map(([figure, caption]) => `${figure} ${caption}`)
		).toEqual([
			'1 match played',
			'1 day played',
			'1 win in your best run',
			'1 of 1 close game won',
			'1 of 1 doubles match with your most frequent partner'
		]);
	});

	it('gives the best run a card from 3 wins', () => {
		const card = (bestWinStreak: number) =>
			recapTiles(recapOf({ bestWinStreak }), NOW).find((tile) => tile.key === 'run')!.card;
		expect(card(2)).toBeNull();
		expect(card(3)).not.toBeNull();
	});

	it('gives close games a card from 5 of them, with none won too', () => {
		const card = (won: number, lost: number) =>
			recapTiles(recapOf({ closeGames: { won, lost } }), NOW).find((tile) => tile.key === 'close')!
				.card;
		expect(card(4, 0)).toBeNull();
		expect(card(3, 2)).not.toBeNull();
		expect(card(0, 5)).not.toBeNull();
	});
});

const cards = (...args: Parameters<typeof recapTiles>) =>
	recapTiles(...args).map(({ card }) => ({
		title: card!.title,
		file: card!.fileName,
		text: card!.text,
		picture: card!.spec(null).description
	}));

describe('the cards', () => {
	it('say the year under way as "so far"', () => {
		expect(cards(recapOf(), NOW)).toEqual([
			{
				title: 'Share your matches played',
				file: 'open-2026-matches-played.png',
				text: 'I played 23 matches on OPEN in 2026 so far.',
				picture: '2026 so far. 23 matches played. openpb.org'
			},
			{
				title: 'Share your days played',
				file: 'open-2026-days-played.png',
				text: 'My matches on OPEN in 2026 so far were on 18 days.',
				picture: '2026 so far. 18 days played. openpb.org'
			},
			{
				title: 'Share your best run',
				file: 'open-2026-best-run.png',
				text: 'My best run on OPEN in 2026 so far is 5 wins in a row.',
				picture: 'Best run · 2026 so far. 5 wins in a row. openpb.org'
			},
			{
				title: 'Share your close games',
				file: 'open-2026-close-games.png',
				text: 'I won 5 of 8 close games on OPEN in 2026 so far.',
				picture: '2026 so far. 5 of 8 close games won. openpb.org'
			},
			{
				title: 'Share your partner matches',
				file: 'open-2026-partner-matches.png',
				text: 'I played 12 of my 20 doubles matches on OPEN in 2026 so far with my most frequent partner.',
				picture: '2026 so far. 12 of 20 doubles matches with your most frequent partner. openpb.org'
			}
		]);
	});

	it('say last year as the year alone', () => {
		const last = cards(recapOf({ year: 2025 }), NOW);
		expect(last.map(({ file }) => file)).toEqual([
			'open-2025-matches-played.png',
			'open-2025-days-played.png',
			'open-2025-best-run.png',
			'open-2025-close-games.png',
			'open-2025-partner-matches.png'
		]);
		expect(last[0].text).toBe('I played 23 matches on OPEN in 2025.');
		expect(last[2].picture).toBe('Best run · 2025. 5 wins in a row. openpb.org');
		expect(JSON.stringify(last)).not.toMatch(/2026|so far/);
	});

	it('take the singular for a count of 1', () => {
		const [, days, , partner] = cards(
			recapOf({
				daysPlayed: 1,
				closeGames: { won: 0, lost: 0 },
				partner: { matchesTogether: 1, doublesMatches: 1 }
			}),
			NOW
		);
		expect(days.text).toBe('My matches on OPEN in 2026 so far were on 1 day.');
		expect(days.picture).toBe('2026 so far. 1 day played. openpb.org');
		expect(partner.text).toBe(
			'I played my 1 doubles match on OPEN in 2026 so far with my most frequent partner.'
		);
	});

	it('hold the name on the picture only, and no code or rating', () => {
		for (const { card } of recapTiles(recapOf(), NOW)) {
			expect(card!.spec(' Riley Marsh ').description).toBe(
				`Riley Marsh. ${card!.spec(null).description}`
			);
			expect(card!.title + card!.text + card!.fileName).not.toContain('Riley');
			const all = JSON.stringify(card!.spec(null)) + card!.text;
			expect(all).not.toMatch(/OPEN rating|demonstration|https?:/i);
			expect(all).not.toMatch(/[A-Z]-[A-Z0-9]{4}/);
		}
	});
});

describe('recapRatings', () => {
	it('puts Doubles first, with both ratings as sent and a card', () => {
		const [doubles, singles] = recapRatings(recapOf(), NOW);
		expect(doubles).toMatchObject({
			format: 'doubles',
			label: 'Doubles',
			ratings: [
				{ label: 'Before 2026', rating: '3.30', level: 'building' },
				{ label: 'Latest in 2026', rating: '3.41', level: 'reliable' }
			]
		});
		expect(singles).toMatchObject({
			format: 'singles',
			ratings: [{ label: 'Latest in 2026', rating: '2.95', level: 'new' }]
		});
	});

	it('calls the first rating of the year that', () => {
		const [one] = recapRatings(
			recapOf({ ratings: [ratingOf('doubles', { firstRated: true })] }),
			NOW
		);
		expect(one.ratings.map(({ label }) => label)).toEqual(['First in 2026', 'Latest in 2026']);
	});

	it('leaves out a format that was not sent', () => {
		expect(recapRatings(recapOf({ ratings: [] }), NOW)).toEqual([]);
		expect(
			recapRatings(recapOf({ ratings: [ratingOf('singles')] }), NOW).map(({ format }) => format)
		).toEqual(['singles']);
	});

	it('has a card that shows the same, with the Demonstration label', () => {
		const [{ card }] = recapRatings(recapOf(), NOW);
		expect(card.title).toBe('Share your Doubles rating in 2026');
		expect(card.fileName).toBe('open-2026-doubles-rating.png');
		expect(card.text).toBe(
			'My Doubles rating on OPEN in 2026 so far. It is a demonstration rating.'
		);
		expect(card.spec(null)).toMatchObject({
			name: null,
			format: 'Doubles',
			ratings: [
				{ label: 'Before 2026', rating: '3.30', level: 'building', levelLabel: 'Building' },
				{ label: 'Latest in 2026', rating: '3.41', level: 'reliable', levelLabel: 'Reliable' }
			],
			pill: 'Demonstration rating',
			description:
				'Doubles rating. Before 2026: 3.30, Reliability: Building. Latest in 2026: 3.41, Reliability: Reliable. Demonstration rating. openpb.org'
		});
		expect(card.spec('Riley Marsh').name).toBe('Riley Marsh');
		expect(card.spec('Riley Marsh').description).toMatch(/^Riley Marsh\. Doubles rating\. /);
	});

	it('works out no difference, whichever way the ratings went', () => {
		for (const [before, after] of [
			[3.3, 3.41],
			[3.41, 3.3]
		]) {
			const [{ card, ratings }] = recapRatings(
				recapOf({
					ratings: [
						ratingOf('doubles', {
							before: storedOf(before, 'building'),
							after: storedOf(after, 'building')
						})
					]
				}),
				NOW
			);
			const all = JSON.stringify([card.spec(null), card.text, card.title, ratings]);
			expect(all).not.toMatch(/0\.11|[+−]|\b(up|down|rose|fell|gained|lost)\b|OPEN rating/i);
		}
	});
});

describe('recapUnlock', () => {
	it.each([
		[0, 'You have no matches that count in 2026 yet.', 'Your recap shows here after 5 matches.'],
		[1, 'You have played 1 match that counts in 2026.', 'Play 4 more to see your recap.'],
		[3, 'You have played 3 matches that count in 2026.', 'Play 2 more to see your recap.']
	])('says what there is this year, after %i', (matches, text, unlock) => {
		expect(recapUnlock(sparseOf(matches), NOW)).toEqual({ text, unlock });
	});

	it.each([
		[0, 'You have no matches that count in 2025.'],
		[1, 'You played 1 match that counts in 2025.'],
		[3, 'You played 3 matches that count in 2025.']
	])('says what there was last year, after %i', (matches, text) => {
		expect(recapUnlock(sparseOf(matches, { year: 2025 }), NOW)).toEqual({
			text,
			unlock: 'A recap needs 5 matches.'
		});
	});

	it('uses the numbers as sent', () => {
		const other = { minimum: 8, needed: 6 };
		expect(recapUnlock(sparseOf(3, other), NOW).unlock).toBe('Play 6 more to see your recap.');
		expect(recapUnlock(sparseOf(0, other), NOW).unlock).toBe(
			'Your recap shows here after 8 matches.'
		);
		expect(recapUnlock(sparseOf(3, { ...other, year: 2025 }), NOW).unlock).toBe(
			'A recap needs 8 matches.'
		);
	});
});

it('the note says what is left out, in the words of When you play', () => {
	expect(RECAP_NOTE).toBe(
		'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together. A close game is one won by 1 or 2 points.'
	);
});
