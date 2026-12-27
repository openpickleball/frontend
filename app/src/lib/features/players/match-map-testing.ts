import type { MappedMatch, MatchMap, RatingChange } from './types.js';

// Made-up matches and rating changes for the tests of "Match map" (frontend#920). The counts never
// add up to the matches listed, so a test that reads one shows that the app prints what was sent.

const day = (index: number) => new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10);

/** Matches with these values, one a day from 1 Oct 2026, oldest first. */
export const matchesOf = (...values: Partial<MappedMatch>[]): MappedMatch[] =>
	values.map((value, index) => ({
		code: `M-${index + 1}`,
		playedOn: day(index),
		result: 'win',
		opponentRating: 3.5,
		...value
	}));

/** Six matches: M-2 and M-3 share a spot, M-4 is on their day but well above, the rest stand alone. */
export const FULL: MatchMap = {
	format: 'doubles',
	state: 'ready',
	minimum: 5,
	needed: 0,
	matchesCompared: 24,
	matchesLeftOut: 0,
	olderMatchesCount: 0,
	matches: matchesOf(
		{ opponentRating: 3.404 },
		{ playedOn: day(9), opponentRating: 3.2, result: 'loss' },
		{ playedOn: day(9), opponentRating: 3.21 },
		{ playedOn: day(9), opponentRating: 4.05 },
		{ playedOn: day(19), opponentRating: 3.12, result: 'neither' },
		{ playedOn: day(29), opponentRating: 3.655 }
	),
	demonstration: true
};

export const SPARSE: MatchMap = {
	...FULL,
	state: 'sparse',
	needed: 2,
	matchesCompared: 3,
	matches: []
};

export const EMPTY: MatchMap = { ...SPARSE, state: 'empty', needed: 5, matchesCompared: 0 };

/** A rating change recorded at `recordedAt`. */
export const change = (
	recordedAt: string,
	value: number,
	more: Partial<RatingChange> = {}
): RatingChange => ({
	format: 'doubles',
	kind: 'live_update',
	value,
	delta: null,
	recordedAt,
	match: null,
	reliability: 50,
	reliabilityLevel: 'building',
	established: true,
	demonstration: true,
	...more
});
