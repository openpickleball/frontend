/**
 * Did these two teams already report a match on this day? Two teams often play twice in one day,
 * and only a player can say whether a second report is a second match (backend ADR 0148). These
 * rules find what to ask about. They never decide that two matches are two.
 */
import type { MatchCode } from './codes';
import { isSelfReported, type Match } from './models';

/** The most earlier reports a new match can name (`separate_from`). */
export const MAX_SEPARATE_FROM = 10;

/** Two teams' OPEN codes. Null is a player whose code the API hides. */
export type Teams = {
	teamA: readonly (string | null)[];
	teamB: readonly (string | null)[];
};

/** A match as these rules compare it: who played, when, and each game's points. */
export type Report = Teams & {
	playedOn: string;
	games: readonly { teamA: number; teamB: number }[];
};

/** A team as one text, whatever the order of its players. Null when a player is hidden. */
function teamKey(codes: readonly (string | null)[]): string | null {
	return codes.includes(null) ? null : [...codes].sort().join(',');
}

/**
 * How the teams of `b` stand to those of `a`: the same way round, swapped, or other teams. Teams
 * with a hidden player are never the same: the app can't tell who it is.
 */
function facing(a: Teams, b: Teams): 'same' | 'swapped' | null {
	const [a1, a2, b1, b2] = [a.teamA, a.teamB, b.teamA, b.teamB].map(teamKey);
	if (a1 === null || a2 === null) return null;
	if (a1 === b1 && a2 === b2) return 'same';
	return a1 === b2 && a2 === b1 ? 'swapped' : null;
}

/** True for the same two teams, in either order, with the players of each in any order. */
export function sameTeams(a: Teams, b: Teams): boolean {
	return facing(a, b) !== null;
}

/** True when the same two teams also have the same points in every game. */
export function sameScores(a: Omit<Report, 'playedOn'>, b: Omit<Report, 'playedOn'>): boolean {
	const way = facing(a, b);
	if (way === null || a.games.length !== b.games.length) return false;
	return a.games.every((game, index) => {
		const other = b.games[index];
		return way === 'same'
			? game.teamA === other.teamA && game.teamB === other.teamB
			: game.teamA === other.teamB && game.teamB === other.teamA;
	});
}

/** A match in the shape these rules compare. */
export function reportOf(match: Pick<Match, 'teamA' | 'teamB' | 'playedOn' | 'games'>): Report {
	return {
		teamA: match.teamA.players.map((player) => player.code),
		teamB: match.teamB.players.map((player) => player.code),
		playedOn: match.playedOn,
		games: match.games
	};
}

/**
 * True when `match` is an earlier report of these teams on this day: players reported it
 * themselves, and it is not voided. Its scores don't matter. Only such a match can be named.
 */
export function isEarlierReport(match: Match, own: Omit<Report, 'games'>): boolean {
	return (
		match.status !== 'voided' &&
		match.playedOn === own.playedOn &&
		isSelfReported(match) &&
		sameTeams(reportOf(match), own)
	);
}

/**
 * The codes to name once the player says they played again: those already named, then the matches
 * they were shown, up to the limit. The ones with the same scores come first, because the backend
 * refuses the new match until each of those is named.
 */
export function withNamed(
	named: readonly MatchCode[],
	earlier: readonly Match[],
	own: Report
): MatchCode[] {
	const exact = (match: Match) => sameScores(reportOf(match), own);
	const shown = [...earlier.filter(exact), ...earlier.filter((match) => !exact(match))];
	return [...new Set([...named, ...shown.map((match) => match.code)])].slice(0, MAX_SEPARATE_FROM);
}

/** The match that is already there when the player says it is the same one: same scores, else the newest. */
export function sameMatch(earlier: readonly Match[], own: Report): Match | undefined {
	return (
		earlier.find((match) => sameScores(reportOf(match), own)) ??
		[...earlier].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
	);
}
