import { describe, expect, it } from 'vitest';
import { hasCardStats, playerCard, playerCardSpec } from './player-card.js';
import {
	DOUBLES,
	DOUBLES_STATS,
	SINGLES,
	SINGLES_STATS,
	cardInput,
	cardRating,
	cardStats
} from './player-card-testing.js';
import { fit } from './share-card.js';
import { formatStats } from './stats-testing.js';

// The player card's words (frontend#922). Every name, place and number is made up.

/** The rows as "label: Doubles value | Singles value". */
const rows = (...args: Parameters<typeof cardInput>) =>
	playerCardSpec(cardInput(...args)).rows.map(
		({ label, values }) => `${label}: ${values.map((value) => value ?? 'none').join(' | ')}`
	);
const only = (stats: Parameters<typeof formatStats>[0], bestRun = 0) => ({
	ratings: [DOUBLES],
	stats: cardStats({ formats: [formatStats(stats)], bestRuns: { doubles: bestRun } })
});

describe('playerCardSpec', () => {
	it('has each rating with its level, and the stats of both formats side by side', () => {
		const spec = playerCardSpec(cardInput());
		expect(spec).toMatchObject({
			name: 'Riley Marsh',
			initials: 'RM',
			place: 'Austin, TX',
			columns: [
				{ format: 'Doubles', rating: '3.62', level: 'reliable', levelLabel: 'Reliable' },
				{ format: 'Singles', rating: '3.41', level: 'building', levelLabel: 'Building' }
			],
			label: 'Demonstration ratings',
			host: 'openpb.org'
		});
		expect(rows()).toEqual([
			'Matches: 48 | 12',
			'Won-Lost: 29-19 | 7-5',
			'Points won: 53% | 51%',
			'Best run: 6 | 3'
		]);
	});

	it('says what the picture shows, in its order', () => {
		expect(playerCardSpec(cardInput({ picture: {} as HTMLImageElement })).description).toBe(
			'Profile picture. Riley Marsh. Austin, TX. ' +
				'Doubles rating 3.62. Reliability: Reliable. 48 matches, 29 won, 19 lost, 53% of points won, best run 6 wins. ' +
				'Singles rating 3.41. Reliability: Building. 12 matches, 7 won, 5 lost, 51% of points won, best run 3 wins. ' +
				'Demonstration ratings. openpb.org'
		);
	});

	it('counts one match and one win in the singular', () => {
		const one = only({ matchesPlayed: 1, wins: 1, losses: 0, pointsWonPercentage: 55 }, 1);
		expect(playerCardSpec(cardInput(one)).description).toContain(
			'1 match, 1 won, 0 lost, 55% of points won, best run 1 win. Demonstration rating. '
		);
	});

	it.each([
		['the name', { name: null }, /Riley|Marsh|RM/],
		['the place', { place: null }, /Austin|TX/],
		['the stats', { stats: null }, /48|29|19|53|matches|Best run|best run/],
		['the picture', { picture: null }, /picture/i]
	])('holds nothing of %s when it is off', (_, off, words) => {
		const on = cardInput({ picture: {} as HTMLImageElement });
		expect(JSON.stringify(playerCardSpec(on)).replace('"picture":{}', '"Profile picture"')).toMatch(
			words
		);
		const spec = playerCardSpec({ ...on, ...off });
		const { picture, ...said } = spec;
		expect(JSON.stringify(said).replace('"initials":null', '')).not.toMatch(words);
		if ('picture' in off) expect(picture).toBeNull();
	});

	it('treats a blank name or place as none', () => {
		const spec = playerCardSpec(cardInput({ name: '  ', place: ' ' }));
		expect(spec).toMatchObject({ name: null, initials: null, place: null });
		expect(spec.description).toMatch(/^Doubles rating 3\.62\. /);
	});

	it('leaves out a best run of 0, or one longer than the wins shown', () => {
		expect(rows(only({ wins: 3 }, 3))).toContain('Best run: 3');
		expect(rows(only({ wins: 3 }, 4)).join()).not.toContain('Best run');
		expect(rows(only({ wins: 3 }, 0)).join()).not.toContain('Best run');
		expect(playerCardSpec(cardInput(only({ wins: 3 }, 4))).description).not.toContain('best run');
	});

	it('leaves out a share of points the backend did not send', () => {
		const spec = cardInput(only({ pointsWonPercentage: null }));
		expect(playerCardSpec(spec).rows.map(({ label }) => label)).toEqual(['Matches', 'Won-Lost']);
		expect(playerCardSpec(spec).description).not.toContain('points');
	});

	it('leaves a place empty in a row that only one format has', () => {
		expect(rows({ stats: cardStats({ bestRuns: { doubles: 6, singles: 0 } }) })).toContain(
			'Best run: 6 | none'
		);
		// A rating with no stats entry shows its rating alone.
		expect(rows({ stats: cardStats({ formats: [SINGLES_STATS] }) })).toEqual([
			'Matches: none | 12',
			'Won-Lost: none | 7-5',
			'Points won: none | 51%',
			'Best run: none | 3'
		]);
	});

	it('shows only the formats with a rating, and one of them in the singular', () => {
		const spec = playerCardSpec(cardInput({ ratings: [SINGLES] }));
		expect(spec.columns.map(({ format }) => format)).toEqual(['Singles']);
		expect(spec.rows[0]).toEqual({ label: 'Matches', values: ['12'] });
		expect(spec.label).toBe('Demonstration rating');
		expect(JSON.stringify(spec)).not.toContain('Doubles');
	});

	it('says every level the backend sent', () => {
		const spec = playerCardSpec(cardInput({ ratings: [cardRating({ reliabilityLevel: 'new' })] }));
		expect(spec.columns[0]).toMatchObject({ level: 'new', levelLabel: 'New' });
	});
});

describe('hasCardStats', () => {
	it('is true only with a counted match in a format on the card', () => {
		expect(hasCardStats([DOUBLES], cardStats({ formats: [DOUBLES_STATS] }))).toBe(true);
		expect(hasCardStats([DOUBLES], cardStats({ formats: [SINGLES_STATS] }))).toBe(false);
		expect(
			hasCardStats([DOUBLES], cardStats({ formats: [formatStats({ matchesPlayed: 0 })] }))
		).toBe(false);
		expect(hasCardStats([DOUBLES], null)).toBe(false);
	});
});

describe('playerCard', () => {
	it('shares fixed words, with no name, place, number or code', () => {
		const card = playerCard(cardInput());
		expect(card.title).toBe('Share your player card');
		expect(card.fileName).toBe('open-player-card.png');
		expect(card.text).toBe('My player card on OPEN. The ratings are demonstration ratings.');
		expect(playerCard(cardInput({ ratings: [DOUBLES] })).text).toBe(
			'My player card on OPEN. The rating is a demonstration rating.'
		);
	});

	it('never calls a rating an OPEN rating, and holds no code or link', () => {
		const card = playerCard(cardInput());
		const all = JSON.stringify(playerCardSpec(cardInput())) + card.text + card.fileName;
		expect(all).not.toMatch(/OPEN rating/i);
		expect(all).not.toMatch(/[A-Z0-9]{4}-[A-Z0-9]{4}/);
		expect(all).not.toMatch(/https?:/);
	});

	it("gives the dialog the picture's words", () => {
		expect(playerCard(cardInput()).spec(null).description).toBe(
			playerCardSpec(cardInput()).description
		);
	});
});

describe('a text too long for its line', () => {
	it('is cut between letters, never inside one', () => {
		// Every unit of a string is 10 wide here, so a letter of two units can end at the edge.
		const ctx = {
			measureText: (text: string) => ({ width: text.length * 10 })
		} as CanvasRenderingContext2D;
		const wide = '\u{20BB7}'.repeat(4);
		expect(fit(ctx, wide, 60)).toBe(`${'\u{20BB7}'.repeat(2)}…`);
		expect(fit(ctx, wide, 80)).toBe(wide);
		expect(fit(ctx, 'Riley Marsh', 70)).toBe('Riley…');
	});
});
