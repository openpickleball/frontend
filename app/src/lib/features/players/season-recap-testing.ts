import type { SeasonRecap, StoredRating, YearRating } from './types.js';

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
