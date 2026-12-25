import type { EventRecap, MonthRecap, SeasonRecap, StoredRating, YearRating } from './types.js';

/** A made-up recap for tests: a ready 2026, with every part there. */
export const recapOf = (more: Partial<SeasonRecap> = {}): SeasonRecap => ({
	year: 2026,
	state: 'ready',
	minimum: 5,
	needed: 0,
	matchesPlayed: 23,
	daysPlayed: 18,
	bestWinStreak: 5,
	closeGames: { won: 5, lost: 3 },
	partner: { matchesTogether: 12, doublesMatches: 20 },
	ratings: [
		ratingOf('singles', { firstRated: true, before: null, after: storedOf(2.954, 'new') }),
		ratingOf('doubles')
	],
	...more
});

/** Under 5 matches, as the backend sends it: counts only. */
export const sparseOf = (matchesPlayed: number, more: Partial<SeasonRecap> = {}): SeasonRecap =>
	recapOf({
		state: matchesPlayed === 0 ? 'empty' : 'sparse',
		needed: 5 - matchesPlayed,
		matchesPlayed,
		daysPlayed: matchesPlayed,
		bestWinStreak: 0,
		closeGames: { won: 0, lost: 0 },
		partner: null,
		ratings: [],
		...more
	});

export function storedOf(
	value: number,
	reliabilityLevel: StoredRating['reliabilityLevel']
): StoredRating {
	return { value, reliabilityLevel, demonstration: true };
}

export function ratingOf(format: YearRating['format'], more: Partial<YearRating> = {}): YearRating {
	return {
		format,
		firstRated: false,
		before: storedOf(3.3, 'building'),
		after: storedOf(3.41, 'reliable'),
		...more
	};
}

/** A ready September 2026. */
export const monthOf = (more: Partial<MonthRecap> = {}): MonthRecap => ({
	...recapOf(),
	month: 9,
	minimum: 3,
	matchesPlayed: 9,
	daysPlayed: 7,
	bestWinStreak: 4,
	closeGames: { won: 3, lost: 2 },
	partner: { matchesTogether: 4, doublesMatches: 6 },
	...more
});

/** Under 3 matches in a month. */
export const sparseMonthOf = (played: number, more: Partial<MonthRecap> = {}): MonthRecap => ({
	...sparseOf(played),
	month: 9,
	minimum: 3,
	needed: 3 - played,
	...more
});

/** A ready recap of a made-up event. */
export const eventOf = (more: Partial<EventRecap> = {}): EventRecap => ({
	event: { code: 'E-AAAA-AAAA', name: 'Larkspur Winter League' },
	state: 'ready',
	minimum: 2,
	needed: 0,
	matchesPlayed: 6,
	daysPlayed: 2,
	bestWinStreak: 3,
	closeGames: { won: 3, lost: 2 },
	partner: { matchesTogether: 5, doublesMatches: 6 },
	...more
});

/** One match in the event, the only count under its minimum. */
export const sparseEventOf = (): EventRecap =>
	eventOf({
		state: 'sparse',
		needed: 1,
		matchesPlayed: 1,
		daysPlayed: 1,
		bestWinStreak: 0,
		closeGames: { won: 0, lost: 0 },
		partner: null
	});
