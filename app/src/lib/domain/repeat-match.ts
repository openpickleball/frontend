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

/** Earlier reports in the order to show and name them: the same scores first, then the newest. */
export function orderEarlier(earlier: readonly Match[], own: Report): Match[] {
	const rank = (match: Match) => (sameScores(reportOf(match), own) ? 0 : 1);
	return [...earlier].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}

/**
 * How many earlier reports to ask about for a match that already names `named`: the room left for
 * more. With none left a send doesn't ask any more, so a question that is already there keeps the
 * full limit.
 */
export function askCap(named: readonly MatchCode[]): number {
	const room = MAX_SEPARATE_FROM - named.length;
	return room > 0 ? room : MAX_SEPARATE_FROM;
}

/**
 * What a question that showed `shown` asks about after a read found `there`: the reports of these
 * teams that day, same scores first. Those the match names (`named`) don't count. Empty when the
 * read found none. With some of `shown` gone and nothing new, the ones left. Otherwise the first of
 * `there`, up to `askCap`. When that is `shown` in another order, `shown` itself, so a question
 * changes only when what it asks about does.
 */
export function askNow(
	shown: readonly MatchCode[],
	there: readonly MatchCode[],
	named: readonly MatchCode[]
): MatchCode[] {
	// A report the match names is an answer already given, never a question.
	const fresh = there.filter((code) => !named.includes(code));
	if (fresh.length === 0) return [];
	const asks = fresh.every((code) => shown.includes(code))
		? shown.filter((code) => fresh.includes(code))
		: fresh.slice(0, askCap(named));
	const same = asks.length === shown.length && asks.every((code) => shown.includes(code));
	return same ? [...shown] : asks;
}

/**
 * The codes to name once the player says they played again: those already named, then those they
 * were shown, up to the limit. Give the shown ones in the order of `orderEarlier`: the backend
 * refuses the new match until each one with the same scores is named.
 */
export function withNamed(named: readonly MatchCode[], shown: readonly MatchCode[]): MatchCode[] {
	return [...new Set([...named, ...shown])].slice(0, MAX_SEPARATE_FROM);
}
