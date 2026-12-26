/**
 * Domain models: camelCase types the UI works with. The mappers from the API's
 * `MatchOut` and `ParticipantOut` (`mappers.ts`) build these. Field names follow
 * the API's, converted to camelCase, so the mappers are renames plus `parsePlayerCode`
 * and `parseMatchCode`.
 */
import type { MatchCode, PlayerCode } from './codes';

export const MATCH_FORMATS = ['singles', 'doubles'] as const;
export type MatchFormat = (typeof MATCH_FORMATS)[number];

export const MATCH_STATUSES = ['pending', 'confirmed', 'disputed', 'voided'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

/**
 * A match's one state from the signed-in player's side (`viewer_state`, backend#423), in the
 * schema's `MyMatchState` order. The backend picks it: voided, then disputed, needs-you, on-hold,
 * waiting, confirmed.
 */
export const VIEWER_STATES = [
	'needs-you',
	'waiting',
	'disputed',
	'on-hold',
	'confirmed',
	'voided'
] as const;
export type ViewerState = (typeof VIEWER_STATES)[number];

export const SCORING_TYPES = ['side_out', 'rally'] as const;
export type ScoringType = (typeof SCORING_TYPES)[number];

/** The margins a game can be won by. */
export const WIN_BY_VALUES = [1, 2] as const;
export type WinBy = (typeof WIN_BY_VALUES)[number];

/** How many games a match is played to. */
export const BEST_OF_VALUES = [1, 3, 5] as const;
export type BestOf = (typeof BEST_OF_VALUES)[number];

/** The points a game is played to. */
export const GAME_TARGETS = [11, 15, 21] as const;
export type GameTarget = (typeof GAME_TARGETS)[number];

/** The most games a match can have. */
export const MAX_GAMES = 5;

/** The two sides of a match. */
export type Side = 'a' | 'b';

/**
 * A player in a match. `code` is null for a hidden player, whose name the API replaces with
 * "Deleted player" (the account was deleted) or "Inactive player" (it is turned off).
 */
export type Player = {
	code: PlayerCode | null;
	displayName: string;
};

export type Team = {
	side: Side;
	players: readonly Player[];
};

/** One game's points. `number` starts at 1. */
export type Game = {
	number: number;
	teamA: number;
	teamB: number;
};

/**
 * The Event a match was recorded under (`MatchEventOut`). `organizer` is the Event's organizer's
 * OPEN code. The organizer's name is never sent, read or shown.
 */
export type MatchEvent = {
	code: string;
	name: string;
	organizer: string;
};

/** The Club a match names (`MatchClubOut`). */
export type MatchClub = {
	code: string;
	name: string;
};

/** How the signed-in player's own dispute of an organizer's void stands (`MyVoidDispute`). */
export const MY_VOID_DISPUTES = ['none', 'open', 'withdrawn', 'closed'] as const;
export type MyVoidDispute = (typeof MY_VOID_DISPUTES)[number];

/** How the players' dispute of an organizer's void ended (`VoidDisputeResult`). */
export const VOID_DISPUTE_RESULTS = ['upheld', 'restored', 'corrected', 'expired'] as const;
export type VoidDisputeResult = (typeof VOID_DISPUTE_RESULTS)[number];

/**
 * The players' dispute of the void an Event's organizer made of a match (`VoidDisputeOut`, backend
 * ADR 0131). It never says which player disputed, only whether the signed-in one did. The match
 * stays voided the whole time. Days are UTC days, `YYYY-MM-DD`, kept as text so no time zone shifts
 * them.
 */
export type VoidDispute = {
	/** Whether a dispute is open. For a match recorded in the organizer's trial, nobody can settle it. */
	open: boolean;
	/** The day an open dispute ends by itself, and the void then stands. Null when none is open. */
	endsOn: string | null;
	/**
	 * The last day the signed-in player can dispute the void, or null when they can't. It can be set
	 * while another player's dispute is open: they then join it.
	 */
	canDisputeUntil: string | null;
	/** The signed-in player's own dispute. */
	mine: MyVoidDispute;
	/** How the dispute ended, for every player, or null when it has not. */
	outcome: VoidDisputeResult | null;
};

export type Match = {
	code: MatchCode;
	status: MatchStatus;
	format: MatchFormat;
	/** The date played, `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	playedOn: string;
	bestOf: BestOf;
	scoringType: ScoringType;
	gameTarget: GameTarget;
	/** The margin a game is won by. */
	winBy: WinBy;
	/** The score a game ends at, even without the margin. Null when there is no cap. */
	scoreCap: number | null;
	teamA: Team;
	teamB: Team;
	games: readonly Game[];
	/** The signed-in player's side, or null when they did not play. */
	viewerSide: Side | null;
	/**
	 * The latest confirm, dispute or withdraw the signed-in player recorded, `none` if there is
	 * none. `withdraw` means they withdrew their dispute. The match can still be disputed by
	 * another player. It doesn't say whether a dispute is open: read `canWithdrawDispute`.
	 */
	viewerDecision: 'confirm' | 'dispute' | 'withdraw' | 'none';
	/**
	 * Whether the signed-in player can dispute the match now, as the API answers it. Each player can
	 * dispute a match once, and a dispute they withdrew or an organizer settled counts. Never worked
	 * out from `viewerDecision`, which is only the latest decision. It can be true while another
	 * player disputes the match.
	 */
	canDispute: boolean;
	/** Whether the signed-in player has an open dispute of the match to withdraw, as the API answers it. */
	canWithdrawDispute: boolean;
	/**
	 * Whether any player on each side has confirmed. A dispute is not a confirmation, and a
	 * confirmation stays after the same player disputes or withdraws. A match an organizer
	 * confirmed, or a corrected match, can show both sides false, so read `status` for whether the
	 * match is confirmed. Null when the signed-in player did not play.
	 */
	confirmedBySide: { a: boolean; b: boolean } | null;
	/** When the match was submitted, an ISO time. */
	createdAt: string;
	/** The Event the match was recorded under, or null when it has none. */
	event: MatchEvent | null;
	/** The Club the match names, or null when it has none. */
	club: MatchClub | null;
	/**
	 * The app that sent a match with no Event, or null for any other match. `name` is text the app's
	 * owner chose. It can be empty or long, so show it through `sentBy` in `features/matches`.
	 */
	sentByApp: { name: string } | null;
	/**
	 * Whether the player who reported it said it is another match than one already reported for these
	 * teams on this day (backend ADR 0148). Always false for a match an organizer or an app sent.
	 */
	anotherMatch: boolean;
	/**
	 * The dispute of the organizer's void, or null: the match is not voided, anything else voided it,
	 * or the signed-in account neither played in it nor may settle the dispute.
	 */
	voidDispute: VoidDispute | null;
	/** The match's one state from the signed-in player's side, or null when they did not play. */
	viewerState: ViewerState | null;
	/**
	 * The change this match made to a player's rating, as the engine gave it. From `GET me/matches` and
	 * `GET matches/{code}` it is the signed-in player's own. From `GET players/{code}/matches` it is the
	 * listed player's, never the viewer's (backend ADR 0156). Undefined in every other answer, an
	 * action's included, so the app doesn't know the change then. Null when the backend has no change
	 * to give, such as for a match that does not count (yet), and it never says why. Never computed
	 * here. The player's own comes from OPEN's newest calculation, so it can differ from the rating
	 * history, which keeps the change from when the match was first rated (backend ADR 0166).
	 */
	ratingChange?: { delta: number; provisional: boolean; demonstration: boolean } | null;
	/**
	 * Why the match changed the signed-in player's own rating, in the backend's words, to show as sent
	 * (backend ADR 0166). It is about the `ratingChange` of the same answer, so never keep one without
	 * the other. Only `GET matches/{code}` sends it: undefined in every other answer. Null when the
	 * match does not count now.
	 */
	ratingExplanation?: string | null;
};

/**
 * A match of an organizer's Event, as its organizer sees it. `resultsFile` is the code of the CSV
 * results file that recorded it, or null. `eventLabel` is its label, such as a round, from the
 * file's event column or from the app that sent it, and empty when it has none.
 */
export type EventMatch = Match & { resultsFile: string | null; eventLabel: string };

/**
 * A held match the signed-in account may vouch for (`HoldOut`). A possible duplicate hold keeps
 * a match from counting when another match has the same teams and date. The
 * API never names that other match. `MatchOut` has no hold field, so only the holds list says a
 * match is held. `vouched` is true when the account's own side has vouched on every open hold of
 * the match: a player on their team for a match with no event, or the event's organizer.
 */
export type Hold = {
	match: Match;
	vouched: boolean;
};

export function otherSide(side: Side): Side {
	return side === 'a' ? 'b' : 'a';
}

/**
 * The side a player is on, found by their code in either team, or null when they did not play.
 * Read a match from any player's side with it, not only the signed-in player's (`viewerSide`).
 */
export function sideOf(match: Pick<Match, 'teamA' | 'teamB'>, code: PlayerCode): Side | null {
	if (match.teamA.players.some((player) => player.code === code)) return 'a';
	if (match.teamB.players.some((player) => player.code === code)) return 'b';
	return null;
}

/** The side that won a game, or null for a tie (which the backend refuses). */
export function gameWinner(game: Pick<Game, 'teamA' | 'teamB'>): Side | null {
	if (game.teamA === game.teamB) return null;
	return game.teamA > game.teamB ? 'a' : 'b';
}

/** Games won by each side. */
export function gamesWon(match: Pick<Match, 'games'>): { a: number; b: number } {
	const won = { a: 0, b: 0 };
	for (const game of match.games) {
		const side = gameWinner(game);
		if (side) won[side] += 1;
	}
	return won;
}

/** The side that won the match: the first to win more than half of `bestOf`. Null while undecided. */
export function winner(match: Pick<Match, 'games' | 'bestOf'>): Side | null {
	const needed = Math.floor(match.bestOf / 2) + 1;
	const won = gamesWon(match);
	if (won.a >= needed) return 'a';
	if (won.b >= needed) return 'b';
	return null;
}

/** True while the match waits for confirmation. */
export function isPending(match: Pick<Match, 'status'>): boolean {
	return match.status === 'pending';
}

/** True for a match its players reported themselves: no Event, no Club, and no app sent it. */
export function isSelfReported(match: Pick<Match, 'event' | 'club' | 'sentByApp'>): boolean {
	return match.event === null && match.club === null && match.sentByApp === null;
}

/**
 * True when the match waits for the signed-in player's team to confirm it: they played in it, no
 * one on their team has confirmed, and it is pending, or it is a self-reported match an organizer
 * or an app confirmed. Such a match is rated only once each team confirmed it (backend#647). For
 * that one `viewerState` has to be `needs-you` too. A backend older than backend#664 says that only
 * for a held report that waits for a vouch. If the team has not confirmed it, this is true there as
 * well, and the rating does need the confirmation.
 */
export function needsViewerConfirmation(
	match: Pick<
		Match,
		'status' | 'viewerSide' | 'confirmedBySide' | 'viewerState' | 'event' | 'club' | 'sentByApp'
	>
): boolean {
	if (!match.viewerSide || !match.confirmedBySide) return false;
	if (match.confirmedBySide[match.viewerSide]) return false;
	if (match.status === 'pending') return true;
	return match.status === 'confirmed' && match.viewerState === 'needs-you' && isSelfReported(match);
}

/**
 * True when a confirmed self-reported match is not rated yet because a team has not confirmed it.
 * False while it is not known who confirmed, for someone who did not play.
 */
export function awaitsTeams(
	match: Pick<Match, 'status' | 'confirmedBySide' | 'event' | 'club' | 'sentByApp'>
): boolean {
	if (match.status !== 'confirmed' || !isSelfReported(match) || !match.confirmedBySide) {
		return false;
	}
	return !(match.confirmedBySide.a && match.confirmedBySide.b);
}

/**
 * True when the signed-in player's team has confirmed a pending match and the other team has not.
 */
export function waitingOnOtherTeam(
	match: Pick<Match, 'status' | 'viewerSide' | 'confirmedBySide'>
): boolean {
	if (match.status !== 'pending' || !match.viewerSide || !match.confirmedBySide) return false;
	return (
		match.confirmedBySide[match.viewerSide] && !match.confirmedBySide[otherSide(match.viewerSide)]
	);
}

/** The kinds of Event, as the API names them (`EventKind`). */
export const EVENT_KINDS = ['tournament', 'league', 'rec_verified'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Each kind of Event in plain words. */
export const EVENT_KIND_LABELS: Record<EventKind, string> = {
	tournament: 'Tournament',
	league: 'League',
	rec_verified: 'Verified rec play'
};

/**
 * An Event an organizer runs (`EventOut`). Not named `Event`, which is the DOM's type.
 * `organizer` and `club` are OPEN codes, which the app shows but does not parse.
 */
export type OrganizerEvent = {
	code: string;
	name: string;
	kind: EventKind;
	organizer: string;
	club: string | null;
	/** `YYYY-MM-DD`. Kept as text so no time zone shifts it. */
	startDate: string;
	/** `YYYY-MM-DD`. */
	endDate: string;
};
