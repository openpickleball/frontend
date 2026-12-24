import { describe, expect, it } from 'vitest';
import { ageOn, canShareCard } from './share-age.js';
import { SHARE_URL, cardFileName, cardSpec, shareText } from './share-card.js';
import {
	STREAK_CARD_MINIMUM,
	bestRunCard,
	closeGamesCard,
	comebacksCard,
	decidingGamesCard,
	ratingCard
} from './share-card.js';
import type { Comebacks, Rating, Streaks, WonAndLost } from './types.js';

const on = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe('ageOn', () => {
	it('counts the birth from the last day of the birth month', () => {
		// Born in April 2000: 18 only once April 30 2018 has come.
		expect(ageOn(2000, 4, on('2018-04-29'))).toBe(17);
		expect(ageOn(2000, 4, on('2018-04-30'))).toBe(18);
		// A leap-year February ends on the 29th, counted by the birth year, as the backend does.
		expect(ageOn(2000, 2, on('2018-02-28'))).toBe(17);
		expect(ageOn(2000, 2, on('2018-03-01'))).toBe(18);
		expect(ageOn(2001, 2, on('2019-02-27'))).toBe(17);
		expect(ageOn(2001, 2, on('2019-02-28'))).toBe(18);
	});
});

describe('canShareCard', () => {
	const now = new Date('2026-12-20T10:00:00Z');

	it('is on for an adult', () => {
		expect(canShareCard(1988, 4, now)).toBe(true);
	});

	it('is off before 18, up to the last day of the birth month', () => {
		expect(canShareCard(2008, 12, new Date('2026-12-30T23:00:00Z'))).toBe(false);
		// 18 on December 31 2026 at UTC-12, which is 12:00 UTC on January 1 2027 and later.
		expect(canShareCard(2008, 12, new Date('2026-12-31T11:59:00Z'))).toBe(false);
		expect(canShareCard(2008, 12, new Date('2026-12-31T12:00:00Z'))).toBe(true);
		expect(canShareCard(2012, 1, now)).toBe(false);
	});

	it('is off when the birth is not known or is not a month', () => {
		expect(canShareCard(null, 4, now)).toBe(false);
		expect(canShareCard(1988, undefined, now)).toBe(false);
		expect(canShareCard(1988, 0, now)).toBe(false);
		expect(canShareCard(1988, 13, now)).toBe(false);
		expect(canShareCard(1988.5, 4, now)).toBe(false);
	});
});

describe('cardSpec', () => {
	const base = { format: 'doubles', value: 3.4, level: 'building', name: null } as const;

	it('shows the format, two decimals, the level and the Demonstration label', () => {
		const spec = cardSpec(base);
		expect(spec).toMatchObject({
			format: 'Doubles',
			rating: '3.40',
			level: 'building',
			levelLabel: 'Building',
			pill: 'Demonstration rating',
			host: 'openpb.org',
			name: null
		});
		expect(spec.description).toBe(
			'Doubles rating 3.40. Reliability: Building. Demonstration rating. openpb.org'
		);
	});

	it('has the name only when one is given', () => {
		expect(cardSpec({ ...base, name: 'Riley Marsh' }).name).toBe('Riley Marsh');
		expect(cardSpec({ ...base, name: 'Riley Marsh' }).description).toMatch(/^Riley Marsh\. /);
		expect(cardSpec({ ...base, name: '  ' }).name).toBeNull();
	});

	it('says each level the backend sent', () => {
		expect(cardSpec({ ...base, level: 'new' }).levelLabel).toBe('New');
		expect(cardSpec({ ...base, level: 'reliable' }).levelLabel).toBe('Reliable');
	});

	it('never calls it an OPEN rating or holds a code or a link beyond the host', () => {
		const spec = cardSpec({ ...base, name: 'Riley Marsh' });
		const all = JSON.stringify(spec) + shareText('doubles') + cardFileName('doubles');
		expect(all).not.toMatch(/OPEN rating/i);
		expect(all).not.toMatch(/[A-Z0-9]{3}-[A-Z0-9]{4}/);
		expect(SHARE_URL).toBe('https://openpb.org');
		expect(SHARE_URL).not.toMatch(/\?|#|\/.+/.source.replace('.+', '[^/]'));
	});
});

describe('cardFileName', () => {
	it('names the format and nothing else', () => {
		expect(cardFileName('doubles')).toBe('open-doubles-rating.png');
		expect(cardFileName('mixed_doubles')).toBe('open-mixed-doubles-rating.png');
	});
});

describe('ratingCard', () => {
	const rating: Rating = {
		format: 'singles',
		value: 3.4,
		reliability: 40,
		reliabilityLevel: 'building',
		established: false,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-02',
		percentile: null
	};

	it("has the rating's own title, file, words and picture", () => {
		const card = ratingCard(rating);
		expect(card.title).toBe('Share your Singles rating');
		expect(card.fileName).toBe('open-singles-rating.png');
		expect(card.text).toBe('My Singles rating on OPEN. It is a demonstration rating.');
		for (const name of [null, 'Riley Marsh']) {
			expect(card.spec(name)).toEqual(
				cardSpec({ format: 'singles', value: 3.4, level: 'building', name })
			);
		}
	});
});

const closeGames = (won: number, lost: number): WonAndLost => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won,
	lost,
	share: won / (won + lost)
});

const run = (more: Partial<Streaks>): Streaks => ({
	state: 'ready',
	minimum: 3,
	needed: 0,
	currentResult: 'loss',
	currentLength: 1,
	bestWin: 4,
	...more
});

describe('closeGamesCard', () => {
	it('says the numbers as sent, in the picked format', () => {
		const card = closeGamesCard(closeGames(5, 3), 'doubles');
		expect(card.title).toBe('Share your close games');
		expect(card.fileName).toBe('open-doubles-close-games.png');
		expect(card.text).toBe('I won 5 of 8 close games in my Doubles matches on OPEN.');
		expect(card.spec(null)).toEqual({
			name: null,
			kicker: 'Doubles',
			figure: '5 of 8',
			caption: 'close games won',
			footer: ['Free, open-source pickleball', 'ratings. Join in the app.'],
			host: 'openpb.org',
			description: 'Doubles. 5 of 8 close games won. openpb.org'
		});
	});

	it('follows the format', () => {
		const card = closeGamesCard(closeGames(0, 5), 'singles');
		expect(card.fileName).toBe('open-singles-close-games.png');
		expect(card.text).toBe('I won 0 of 5 close games in my Singles matches on OPEN.');
		expect(card.spec(null)).toMatchObject({ kicker: 'Singles', figure: '0 of 5' });
		expect(card.spec(null).description).toBe('Singles. 0 of 5 close games won. openpb.org');
	});
});

const comebacks = (won: number, matchesCount: number): Comebacks => ({
	state: 'ready',
	minimum: 5,
	needed: 0,
	won,
	matchesCount,
	share: won / matchesCount
});

describe('comebacksCard', () => {
	it('says the numbers as sent, in the picked format', () => {
		const card = comebacksCard(comebacks(4, 5), 'doubles');
		expect(card.title).toBe('Share your comebacks');
		expect(card.fileName).toBe('open-doubles-comebacks.png');
		expect(card.text).toBe(
			'After losing game 1 in a best of 3 or 5, I won 4 of 5 Doubles matches on OPEN.'
		);
		expect(card.spec(null)).toMatchObject({
			kicker: 'Doubles',
			figure: '4 of 5',
			caption: 'best of 3 or 5 matches won after losing game 1',
			description: 'Doubles. 4 of 5 best of 3 or 5 matches won after losing game 1. openpb.org'
		});
	});

	it('follows the format', () => {
		const card = comebacksCard(comebacks(0, 6), 'singles');
		expect(card.fileName).toBe('open-singles-comebacks.png');
		expect(card.text).toBe(
			'After losing game 1 in a best of 3 or 5, I won 0 of 6 Singles matches on OPEN.'
		);
		expect(card.spec(null)).toMatchObject({ kicker: 'Singles', figure: '0 of 6' });
	});
});

describe('decidingGamesCard', () => {
	it('says the numbers as sent, in the picked format', () => {
		const card = decidingGamesCard(closeGames(3, 2), 'doubles');
		expect(card.title).toBe('Share your deciding games');
		expect(card.fileName).toBe('open-doubles-deciding-games.png');
		expect(card.text).toBe('I won 3 of 5 deciding games in my Doubles matches on OPEN.');
		expect(card.spec(null)).toMatchObject({
			kicker: 'Doubles',
			figure: '3 of 5',
			caption: 'deciding games won',
			description: 'Doubles. 3 of 5 deciding games won. openpb.org'
		});
	});

	it('follows the format', () => {
		const card = decidingGamesCard(closeGames(0, 5), 'singles');
		expect(card.fileName).toBe('open-singles-deciding-games.png');
		expect(card.text).toBe('I won 0 of 5 deciding games in my Singles matches on OPEN.');
		expect(card.spec(null)).toMatchObject({ kicker: 'Singles', figure: '0 of 5' });
	});
});

describe('bestRunCard', () => {
	it('says the best run as sent, in the picked format', () => {
		const card = bestRunCard(run({ bestWin: 4 }), 'doubles')!;
		expect(card.title).toBe('Share your best run');
		expect(card.fileName).toBe('open-doubles-best-run.png');
		expect(card.text).toBe('My best Doubles run on OPEN is 4 wins in a row.');
		expect(card.spec(null)).toEqual({
			name: null,
			kicker: 'Best Doubles run',
			figure: '4',
			caption: 'wins in a row',
			footer: ['Free, open-source pickleball', 'ratings. Join in the app.'],
			host: 'openpb.org',
			description: 'Best Doubles run. 4 wins in a row. openpb.org'
		});
	});

	it('follows the format', () => {
		const card = bestRunCard(run({ bestWin: 6 }), 'singles')!;
		expect(card.fileName).toBe('open-singles-best-run.png');
		expect(card.text).toBe('My best Singles run on OPEN is 6 wins in a row.');
		expect(card.spec(null)).toMatchObject({ kicker: 'Best Singles run', figure: '6' });
	});

	it('starts at 3 wins, whatever the latest run is', () => {
		expect(STREAK_CARD_MINIMUM).toBe(3);
		expect(bestRunCard(run({ bestWin: 3 }), 'doubles')).not.toBeNull();
		expect(
			bestRunCard(run({ bestWin: 2, currentResult: 'loss', currentLength: 3 }), 'doubles')
		).toBeNull();
		expect(bestRunCard(run({ bestWin: 0 }), 'doubles')).toBeNull();
	});
});

describe.each([
	['close games', closeGamesCard(closeGames(5, 3), 'doubles')],
	['comebacks', comebacksCard(comebacks(4, 5), 'doubles')],
	['deciding games', decidingGamesCard(closeGames(3, 2), 'doubles')],
	['best run', bestRunCard(run({}), 'doubles')!]
])('the %s card', (_, card) => {
	it('has the name only when one is given, and never outside the picture', () => {
		const named = card.spec(' Riley Marsh ');
		expect(named.name).toBe('Riley Marsh');
		expect(named.description).toBe(`Riley Marsh. ${card.spec(null).description}`);
		expect(card.spec('  ')).toEqual(card.spec(null));
		expect(card.title + card.text + card.fileName).not.toContain('Riley');
	});

	it('is not a rating, and holds no code or link beyond the host', () => {
		const all = JSON.stringify(card.spec('Riley Marsh')) + card.text + card.fileName + card.title;
		expect(all).not.toMatch(/demonstration|OPEN rating|clutch/i);
		expect(all).not.toMatch(/[A-Z0-9]{3}-[A-Z0-9]{4}/);
		expect(all).not.toMatch(/https?:/);
	});
});
