import type { Performance, PerformanceMatch } from './types.js';

// Made-up results for the tests of "Results against your rating" (frontend#798).

/**
 * Matches with these differences, one a day from 1 Oct 2026, oldest first. The shares never add up
 * to the difference, so a test that reads one shows that the app prints what was sent.
 */
export const matchesWith = (...differences: number[]): PerformanceMatch[] =>
	differences.map((difference, index) => ({
		code: `M-${index + 1}`,
		playedOn: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
		expectedShare: 0.523,
		actualShare: 0.581,
		difference
	}));

/** Six matches and an average that is not the mean of their differences. */
export const FULL: Performance = {
	format: 'doubles',
	matches: matchesWith(0.058, -0.031, 0.12, 0.0004, -0.084, 0.022),
	matchesCompared: 6,
	matchesLeftOut: 0,
	minimum: 5,
	needed: 0,
	averageDifference: 0.032,
	demonstration: true
};

export const SPARSE: Performance = {
	...FULL,
	matches: matchesWith(0.058, -0.031, 0.12),
	matchesCompared: 3,
	needed: 2,
	averageDifference: null
};

export const EMPTY: Performance = {
	...FULL,
	matches: [],
	matchesCompared: 0,
	needed: 5,
	averageDifference: null
};
