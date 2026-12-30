/**
 * Text for matches: the score line, dates and team names. Pure functions, no Svelte.
 *
 * Scores use a plain hyphen ("11-7, 9-11, 11-5") and ranges an en dash ("1–20 of 47"). No em dashes.
 */
import { formatDelta } from '#lib/features/players/index.js';
import {
	needsViewerConfirmation,
	gameWinner,
	gamesWon,
	winner,
	type Match,
	type MatchStatus,
	type PlayerCode,
	type Side,
	type Team
} from '#lib/domain/index.js';
import type { HoldState } from './cache.svelte.js';

/** What a match row needs when it is about no player and has no viewer, such as in a club's list. */
export type RowMatch = Pick<
	Match,
	'code' | 'format' | 'playedOn' | 'bestOf' | 'teamA' | 'teamB' | 'games'
> & {
	/** The Event's name, or null for a match with no Event. */
	eventName: string | null;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

/** `YYYY-MM-DD` as a UTC date, so no time zone moves the day. Null when it is not a date. */
function parseDay(playedOn: string): Date | null {
	const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(playedOn);
	if (!found) return null;
	const [, year, month, day] = found;
	const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
	if (Number.isNaN(date.getTime())) return null;
	// 31 February rolls over into March: not a date.
	return date.getUTCMonth() === Number(month) - 1 ? date : null;
}

/** "14 Nov 2026". Falls back to the text it was given. */
export function formatDate(playedOn: string): string {
	const date = parseDay(playedOn);
	if (!date) return playedOn;
	return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)} ${date.getUTCFullYear()}`;
}

/** "Sat 14 Nov", for list rows. Falls back to the text it was given. */
export function formatShortDate(playedOn: string): string {
	const date = parseDay(playedOn);
	if (!date) return playedOn;
	return `${WEEKDAYS[date.getUTCDay()].slice(0, 3)} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
}

/** "14 Nov", for the match page's browser tab. Falls back to the text it was given. */
export function formatDayMonth(playedOn: string): string {
	const date = parseDay(playedOn);
	if (!date) return playedOn;
	return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
}

/** "Saturday 14 November 2026". */
export function formatLongDate(playedOn: string): string {
	const date = parseDay(playedOn);
	if (!date) return playedOn;
	const day = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
	return `${WEEKDAYS[date.getUTCDay()]} ${day}`;
}

/**
 * "11-7, 9-11, 11-5". Shown from the point of view of `from`: that side's points come first.
 * With no side, team A's come first, as recorded.
 */
export function scoreLine(match: Pick<Match, 'games'>, from: Side = 'a'): string {
	return match.games
		.map((game) => (from === 'a' ? `${game.teamA}-${game.teamB}` : `${game.teamB}-${game.teamA}`))
		.join(', ');
}

/** The points one side scored in each game, and whether it won that game. */
export function sideScores(
	match: Pick<Match, 'games'>,
	side: Side
): { points: number; won: boolean }[] {
	return match.games.map((game) => ({
		points: side === 'a' ? game.teamA : game.teamB,
		won: gameWinner(game) === side
	}));
}

/** "Won 2–1" (with an en dash): the games `side` won, then the games it lost. */
export function wonTag(match: Pick<Match, 'games'>, side: Side): string {
	const won = gamesWon(match);
	return side === 'a' ? `Won ${won.a}–${won.b}` : `Won ${won.b}–${won.a}`;
}

/**
 * Player names, such as "Tamsin Vale and Oren Quill". A hidden player reads as the API names
 * them, "Deleted player" or "Inactive player".
 * Pass `you` to mark the player's own name.
 */
export function teamNames(team: Team, you?: PlayerCode | null): string {
	const names = team.players.map((player) =>
		you && player.code === you ? `${player.displayName} (you)` : player.displayName
	);
	if (names.length <= 2) return names.join(' and ');
	return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Team names for a list row, as in the mockups: "You & Oren Quill" and "Bea Marlowe & Kit Ashdown". */
export function rowTeamNames(team: Team, you: PlayerCode | null): string {
	const names = team.players.map((player) =>
		you && player.code === you ? 'You' : player.displayName
	);
	return names.join(' & ');
}

export function formatName(format: Match['format']): string {
	return format === 'singles' ? 'Singles' : 'Doubles';
}

/** "Doubles, best of 3", or "Singles, 1 game". */
export function matchTitle(match: Pick<Match, 'format' | 'bestOf'>): string {
	const games = match.bestOf === 1 ? '1 game' : `best of ${match.bestOf}`;
	return `${formatName(match.format)}, ${games}`;
}

export function scoringName(scoring: Match['scoringType']): string {
	return scoring === 'rally' ? 'Rally' : 'Side-out';
}

export const STATUS_LABELS: Record<MatchStatus, string> = {
	pending: 'Pending',
	confirmed: 'Confirmed',
	disputed: 'Disputed',
	voided: 'Voided'
};

/** The tag of a held match the viewer's side has vouched for, or that they can't vouch for. */
export const ON_HOLD_LABEL = 'On hold';

/** The tag that asks the player to confirm or dispute. */
export const NEEDS_CONFIRMATION_LABEL = 'Needs your confirmation';

/** The tag that asks the player, or the organizer's member, to vouch for a held match. */
export const NEEDS_VOUCH_LABEL = 'Needs your vouch';

/** The tag of a pending match the player's team confirmed and the other team has not. */
export const WAITING_LABEL = 'Waiting for the other team';

/**
 * A match's tag: `action` asks something of the player (the warning color), `held` is On hold,
 * `waiting` is Waiting for the other team, and a status is the match's own status.
 */
export type MatchTag = { label: string; tone: MatchStatus | 'held' | 'waiting' | 'action' };

/**
 * The one tag of a match, the same in its row and at the top of its page. It reads the backend's
 * `viewerState`, which already picked one state when the match is in several, so a held confirmed
 * match is "Needs your vouch" or "On hold", never "Confirmed" as well. Needs you has two words:
 * "Needs your confirmation" while the match waits for the player's team to confirm it
 * (`needsViewerConfirmation`), which a confirmed report can too, else "Needs your vouch". That is a
 * lookup on the match, not a second state. For someone who did not play (`viewerState` null), the
 * match's own status, or where the hold stands when the app knows that the match is held (`hold`,
 * from the holds list): "Needs your vouch" until the organizer vouched, then "On hold". A disputed
 * or voided match says that first, as the backend's own order of states does.
 */
export function matchTag(match: Match, hold?: HoldState): MatchTag {
	switch (match.viewerState) {
		case 'needs-you':
			return needsViewerConfirmation(match)
				? { label: NEEDS_CONFIRMATION_LABEL, tone: 'action' }
				: { label: NEEDS_VOUCH_LABEL, tone: 'action' };
		case 'waiting':
			return { label: WAITING_LABEL, tone: 'waiting' };
		case 'on-hold':
			return { label: ON_HOLD_LABEL, tone: 'held' };
		case 'disputed':
		case 'confirmed':
		case 'voided':
			return { label: STATUS_LABELS[match.viewerState], tone: match.viewerState };
		case null:
			if (hold && (match.status === 'pending' || match.status === 'confirmed')) {
				return hold.vouched
					? { label: ON_HOLD_LABEL, tone: 'held' }
					: { label: NEEDS_VOUCH_LABEL, tone: 'action' };
			}
			return { label: STATUS_LABELS[match.status], tone: match.status };
	}
}

/**
 * Who played, for a list row, from the player's side: "With Oren Quill vs Bea Marlowe & Kit
 * Ashdown" for doubles and "Vs Rosa Fenwick" for singles. A hidden player reads as in
 * `teamNames`. For someone who did not play, such as an organizer, both teams: "Tamsin Vale &
 * Oren Quill vs Bea Marlowe & Kit Ashdown".
 */
export function rowPlayers(match: Match, you: PlayerCode | null): string {
	if (!match.viewerSide) {
		return `${rowTeamNames(match.teamA, null)} vs ${rowTeamNames(match.teamB, null)}`;
	}
	const [mine, theirs] =
		match.viewerSide === 'a' ? [match.teamA, match.teamB] : [match.teamB, match.teamA];
	const opponents = rowTeamNames(theirs, null);
	const partners = mine.players.filter((player) => !you || player.code !== you);
	if (match.format === 'singles' || partners.length === 0) return `Vs ${opponents}`;
	return `With ${partners.map((player) => player.displayName).join(' & ')} vs ${opponents}`;
}

/** "Won" or "Lost", from the player's side. Null for someone who did not play, or no winner. */
export function resultWord(match: Match): 'Won' | 'Lost' | null {
	const won = winner(match);
	if (!match.viewerSide || won === null) return null;
	return won === match.viewerSide ? 'Won' : 'Lost';
}

/**
 * The side to read the match from: the signed-in player's own, as the API says (`viewerSide`).
 * Team A for someone who did not play.
 */
export function viewpoint(match: Pick<Match, 'viewerSide'>): Side {
	return match.viewerSide ?? 'a';
}

/**
 * The result in words, read from the player's side: "You and Oren Quill beat Bea Marlowe and Kit
 * Ashdown". A player's own name reads "You". Reads "played" while the match has no winner.
 */
export function matchHeadline(match: Match, you: PlayerCode | null): string {
	const from = viewpoint(match);
	const names = (team: Team) =>
		team.players
			.map((player) => (you && player.code === you ? 'You' : player.displayName))
			.join(' and ');
	const won = winner(match);
	const verb = won === null ? 'played' : won === from ? 'beat' : 'lost to';
	const [mine, theirs] = from === 'a' ? [match.teamA, match.teamB] : [match.teamB, match.teamA];
	return `${names(mine)} ${verb} ${names(theirs)}`;
}

/**
 * One sentence for a screen reader: who played, the score, the tag (`matchTag`) and the
 * rating line (`ratingLine`), as the row shows them.
 */
export function rowLabel(match: Match, you: PlayerCode | null, hold?: HoldState): string {
	const from = viewpoint(match);
	const mine = from === 'a' ? match.teamA : match.teamB;
	const theirs = from === 'a' ? match.teamB : match.teamA;
	const won = winner(match);
	const verb = won === null ? 'played' : won === from ? 'beat' : 'lost to';
	const rating = ratingLine(match);
	const said = `${formatDate(match.playedOn)}, ${matchTitle(match)}. ${teamNames(mine, you)} ${verb} ${teamNames(theirs, you)}, ${scoreLine(match, from)}. ${matchTag(match, hold).label}.`;
	return rating ? `${said} ${rating.text}.` : said;
}

/** "1–20 of 47" for the page that starts at `offset` and shows `shown` matches. */
export function rangeLabel(offset: number, shown: number, count: number): string {
	if (shown === 0) return `0 of ${count}`;
	return `${offset + 1}–${offset + shown} of ${count}`;
}

/** `?page=2` is the second page of 20. Anything that is not a whole number from 1 up is page 1. */
export function pageFromSearch(search: URLSearchParams): number {
	const raw = search.get('page');
	const page = raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) : 1;
	return page >= 1 ? page : 1;
}

/**
 * The app that sent a match with no Event: its name for Details, and the line for a match row.
 * "An app" and "Sent by an app" when the name is empty or blank. Null for a match no app sent.
 * Never say "organized by" an app. The name can be long, so cut it short where it shows.
 */
export function sentBy(match: Pick<Match, 'sentByApp'>): { name: string; line: string } | null {
	if (!match.sentByApp) return null;
	const name = match.sentByApp.name.trim();
	return name ? { name, line: `Sent by ${name}` } : { name: 'An app', line: 'Sent by an app' };
}

/** "1 match" or "47 matches". */
export function matchCountLabel(count: number): string {
	return count === 1 ? '1 match' : `${count} matches`;
}

/** "Doubles · Sat 7 Nov": the format and the day, under a match's players. */
export function matchSubtitle(match: Pick<Match, 'format' | 'playedOn'>): string {
	return `${formatName(match.format)} · ${formatShortDate(match.playedOn)}`;
}

/**
 * Whether the section holding these rows needs its one Demonstration label: a row shows a change
 * to the player's rating and the backend says that change is a demonstration one. Pass only the
 * rows that show their change.
 */
export function showsDemonstration(matches: readonly Match[]): boolean {
	return matches.some((match) => match.ratingChange?.demonstration === true);
}

/**
 * A number the backend sent as a match's change to a player's rating, in words: "Rating +0.04"
 * or "Rating −0.03", "No rating change" for exactly 0, and "Rating change under 0.01" for a change
 * that two decimals would write as 0.00.
 */
export function ratingChangeLabel(delta: number): string {
	if (delta === 0) return 'No rating change';
	const text = formatDelta(delta);
	return text === '0.00' ? 'Rating change under 0.01' : `Rating ${text}`;
}

/** What a match says about a player's rating, and the change as sent, for its color. */
export type RatingLine = { text: string; delta: number | null };

/**
 * The rating line of a match (frontend#921), from what the backend sent, never worked out here (hard
 * rule 2). With no change, a confirmed match says that it is not available, and any other match that
 * it is not rated.
 *
 * `side` is the side of the player whose change the match carries: the signed-in player's, or on a
 * player's profile that player's. Null when there is nothing to say: that player is in neither team,
 * or the answer that gave this confirmed match has no such field (`undefined`), so the app doesn't
 * know the change.
 */
export function ratingLine(match: Match, side: Side | null = match.viewerSide): RatingLine | null {
	if (!side) return null;
	if (match.ratingChange) {
		const { delta } = match.ratingChange;
		return { text: ratingChangeLabel(delta), delta };
	}
	if (match.status !== 'confirmed') return { text: 'Not rated', delta: null };
	return match.ratingChange === null ? { text: 'Rating change not available', delta: null } : null;
}
