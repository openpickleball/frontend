import { sideOf, type Match, type PlayerCode, type Team } from '#lib/domain/index.js';

export const QUESTION = 'Did you play these teams again?';
export const YES = 'Yes, we played again';
export const NO = "No, it's the same match";
/** What each answer does. It doesn't say that a match counts: the other team confirms each one. */
export const ANSWERS_NOTE = "Yes records this match too. No keeps only what's already there.";

/** What the matches under it are. */
export function alreadyThere(count: number): string {
	return count === 1
		? 'OPEN already has a match between these teams on this day:'
		: `OPEN already has ${count} matches between these teams on this day:`;
}

/** Where an earlier match stands. A voided one is never asked about. */
export const STANDING: Record<Match['status'], string> = {
	pending: 'Waiting for confirmation',
	confirmed: 'Confirmed',
	disputed: 'Disputed',
	voided: 'Voided'
};

/** "11-6, 8-11", the points of `own`'s team first. */
export function ownScores(match: Match, own: string | null): string {
	const onB = own !== null && sideOf(match, own as PlayerCode) === 'b';
	return match.games
		.map((game) => (onB ? `${game.teamB}-${game.teamA}` : `${game.teamA}-${game.teamB}`))
		.join(', ');
}

/** "You and Oren Quill against Bea Marlowe and Kit Ashdown". */
export function whoPlayed(match: Match, own: string | null): string {
	const onB = own !== null && sideOf(match, own as PlayerCode) === 'b';
	const names = (team: Team) =>
		team.players.map((p) => (own !== null && p.code === own ? 'You' : p.displayName)).join(' and ');
	const [mine, theirs] = onB ? [match.teamB, match.teamA] : [match.teamA, match.teamB];
	return `${names(mine)} against ${names(theirs)}`;
}
