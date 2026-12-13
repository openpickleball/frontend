import type { Match, MatchCode } from '#lib/domain/index.js';
import { findOrganizerDispute, findOrganizerVoidDispute } from './services.js';

/**
 * The match if the signed-in member may settle its dispute, from the organizer's disputes or its
 * disputed voids, or null. `match.status` says which of the two it is. Throws when a read it needs
 * fails.
 */
export async function findMatchToSettle(
	code: MatchCode,
	...options: [Parameters<typeof findOrganizerDispute>[1]?]
): Promise<Match | null> {
	return (
		(await findOrganizerDispute(code, ...options)) ??
		(await findOrganizerVoidDispute(code, ...options))
	);
}
