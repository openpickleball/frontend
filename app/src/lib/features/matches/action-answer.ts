import { awaitsTeams, type Match } from '#lib/domain/index.js';
import { matchCache, type MatchCache } from './cache.svelte.js';

/**
 * Whether the words after an action may say that the match the API answered with counts. A held
 * match doesn't: the holds list leaves out some held matches (an Event match, for its players), and
 * the answer's own state has those. Neither does a report that a team still has to confirm. The
 * standard and the Simple match pages both ask this.
 */
export function countsNow(updated: Match, cache: MatchCache = matchCache): boolean {
	return (
		updated.status === 'confirmed' &&
		updated.viewerState === 'confirmed' &&
		!awaitsTeams(updated) &&
		cache.holdOf(updated.code) === undefined
	);
}
