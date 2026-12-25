import type { Rating, ReliabilityPath } from './types.js';

// For tests only: a made-up Doubles rating that is not Reliable yet, with a path to it.

/** The rating, with any part of its path or of the rating itself changed. */
export function ratingWithPath(
	path: Partial<ReliabilityPath> = {},
	more: Partial<Rating> = {}
): Rating {
	return {
		format: 'doubles',
		value: 3.42,
		reliability: 45,
		reliabilityLevel: 'building',
		established: false,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-03',
		percentile: null,
		reliabilityPath: {
			newContacts: 8,
			sameContacts: 15,
			verifiedNeeded: 3,
			connectivityCapped: false,
			assumedMatch: { type: 'league', bestOf: 3, gameTarget: 11 },
			...path
		},
		...more
	};
}
