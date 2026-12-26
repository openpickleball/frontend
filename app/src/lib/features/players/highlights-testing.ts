import type { HighlightMatch, Highlights, RatingGap } from './types.js';

// Made-up highlights for the tests of "Highlights" (frontend#799). The counts, shares, chances and
// lists never add up, so a test that reads one shows that the app prints what was sent.

/** Matches one a day back from 9 Nov 2026, newest first, each with these values. */
export const matchesOf = (prefix: string, ...values: Partial<HighlightMatch>[]): HighlightMatch[] =>
	values.map((value, index) => ({
		code: `M-${prefix}-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 10, 9 - index)).toISOString().slice(0, 10),
		winChance: 0.5,
		opponents: ['Oren Blackwood', 'Nell Reyes'],
		opponentRating: 3.5,
		...value
	}));

const chances = (prefix: string, ...winChances: number[]) =>
	matchesOf(prefix, ...winChances.map((winChance) => ({ winChance })));

const NO_MATCH = {
	state: 'empty',
	minimum: 5,
	needed: 5,
	matchesCount: 0,
	won: 0,
	lost: 0
} as const;

/** The five groups in the API's order, each with these values over an empty one. */
export const gapsOf = (values: Partial<Record<string, Partial<RatingGap>>> = {}): RatingGap[] =>
	(
		[
			['much_lower', null, -0.3],
			['lower', -0.3, -0.1],
			['even', -0.1, 0.1],
			['higher', 0.1, 0.3],
			['much_higher', 0.3, null]
		] as const
	).map(([name, gapFrom, gapTo]) => ({
		name,
		gapFrom,
		gapTo,
		...NO_MATCH,
		share: null,
		...values[name]
	}));

export const FULL: Highlights = {
	format: 'doubles',
	matchesCompared: 21,
	matchesLeftOut: 0,
	upsets: {
		state: 'ready',
		wonCount: 12,
		lostCount: 2,
		matchesLeftOut: 0,
		won: chances('W', 0.314, 0.2, 0.3996, 0.1, 0.25),
		lost: chances('L', 0.68, 0.6004)
	},
	bestWins: {
		state: 'ready',
		minimum: 3,
		needed: 0,
		winsCount: 9,
		// Not in the order of their ratings.
		matches: matchesOf(
			'B',
			{ opponentRating: 4.12 },
			{ opponentRating: 3.655 },
			{ opponentRating: 3.9 }
		)
	},
	ratingGaps: gapsOf({
		much_lower: { state: 'ready', needed: 0, matchesCount: 5 },
		lower: { state: 'sparse', needed: 2, matchesCount: 3, won: 2, lost: 1 },
		higher: { state: 'ready', needed: 0, matchesCount: 6, won: 4, lost: 2, share: 0.5 },
		much_higher: { state: 'ready', needed: 0, matchesCount: 9, won: 3, lost: 5, share: 0.41 }
	}),
	demonstration: true
};

/** Too little for each part. */
export const SPARSE: Highlights = {
	...FULL,
	matchesCompared: 4,
	upsets: { state: 'empty', wonCount: 0, lostCount: 0, matchesLeftOut: 0, won: [], lost: [] },
	bestWins: { state: 'sparse', minimum: 3, needed: 1, winsCount: 2, matches: [] },
	ratingGaps: gapsOf({
		even: { state: 'sparse', needed: 4, matchesCount: 1, won: 0, lost: 1 },
		higher: { state: 'sparse', needed: 2, matchesCount: 3, won: 2, lost: 1 }
	})
};

export const EMPTY: Highlights = {
	...SPARSE,
	matchesCompared: 0,
	bestWins: { state: 'empty', minimum: 3, needed: 3, winsCount: 0, matches: [] },
	ratingGaps: gapsOf()
};
