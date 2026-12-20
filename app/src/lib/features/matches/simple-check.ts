/**
 * Check a score in Simple view (frontend#760, `plans/simple-view/760-check-a-score.md`): which
 * matches the Simple page takes, and its words. Plain functions over `Match`, built on the standard
 * view's own rules and words in `status.ts`, so there is no second rule about who may do what. The
 * backend decides every action (hard rule 6).
 */
import {
	awaitsTeams,
	isSelfReported,
	otherSide,
	type Match,
	type PlayerCode,
	type Team
} from '#lib/domain/index.js';
import type { HoldState } from './cache.svelte.js';
import { formatLongDate, formatName, sentBy, viewpoint } from './format.js';
import {
	CORRECT_APP_NOTE,
	CORRECT_CLUB_NOTE,
	CORRECT_EVENT_NOTE,
	CORRECT_HIDDEN_NOTE,
	DISPUTE_ENDS,
	DISPUTE_ENDS_EVENT,
	canCorrect,
	matchStatusCopy
} from './status.js';

/**
 * A step of the Simple score check after the first page ("Is this score right?"), kept in the
 * browser's history as `page.state.simpleCheck` (shallow routing). The first page has no state.
 */
export type SimpleCheckStep =
	'wrong' | 'fix' | 'fix-ask' | 'dispute' | 'confirmed' | 'fix-sent' | 'disputed' | 'changed';

/** The steps that end the check. Each replaces the history entry it was pressed on. */
export const SIMPLE_ENDINGS: readonly SimpleCheckStep[] = ['confirmed', 'fix-sent', 'disputed'];

export const CHECK_TITLE = 'Is this score right?';
export const WRONG_TITLE = 'What is wrong?';
export const FIX_TITLE = 'What was the right score?';
export const FIX_ASK_TITLE = 'Send the right score?';
export const DISPUTE_TITLE = 'Say this match is wrong?';
export const CONFIRMED_TITLE = 'Thank you. The score is confirmed.';
export const FIX_SENT_TITLE = 'Right score sent';
export const DISPUTED_TITLE = 'You said this match is wrong';
export const CHANGED_TITLE = 'This match changed';

/** What a dispute does, said before the player presses. */
export const DISPUTE_DOES =
	"This marks the match as disputed, and it doesn't count while it's disputed.";

/** The once-only rule, in the standard view's words (the dispute and withdraw dialogs). */
export const DISPUTE_ONCE =
	"You can withdraw your dispute later, but you can only dispute a match once. You can't dispute this match again after you withdraw.";

/**
 * True when the Simple page takes the match: the player played in it, it is not known to be held,
 * and the standard status panel would offer Confirm score. Every other match opens the standard
 * page.
 */
export function simpleCheckable(match: Match, hold?: HoldState): boolean {
	return (
		match.viewerSide !== null &&
		hold === undefined &&
		matchStatusCopy(match, hold).actions.includes('confirm')
	);
}

/**
 * Where "No, something is wrong" goes: "What is wrong?" when the player may correct and dispute,
 * the fix or the dispute when only one is open, and nowhere when neither is.
 */
export function simpleNoStep(match: Match): 'wrong' | 'fix' | 'dispute' | null {
	const correct = canCorrect(match);
	if (correct && match.canDispute) return 'wrong';
	if (correct) return 'fix';
	return match.canDispute ? 'dispute' : null;
}

/** One game from the player's side. */
export type OwnGame = { yours: number; theirs: number };

/** The match's games from the player's side. */
export function ownGames(match: Match): OwnGame[] {
	const flip = viewpoint(match) === 'b';
	return match.games.map((game) => ({
		yours: flip ? game.teamB : game.teamA,
		theirs: flip ? game.teamA : game.teamB
	}));
}

/** The match in words, for the Simple summary. */
export type MatchWords = {
	/** "Doubles. Saturday 14 November 2026." */
	heading: string;
	/** Where the match came from, as far as the API says, or null. */
	source: string | null;
	/** The player's team, then the other one. */
	teams: { label: string; names: string }[];
	/** "Game 1: your team 11, other team 7" */
	games: string[];
	/** "Your team won, 2 games to 1." */
	result: string;
};

const gameCount = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;

/**
 * The match in words, from the player's side. `games` replaces the match's own, for a corrected
 * score. `MatchOut` names no submitter, so the source line names the event, the club or the app,
 * or, for a match its players reported, whether the other team confirmed it already.
 */
export function matchWords(match: Match, own: PlayerCode, games = ownGames(match)): MatchWords {
	const doubles = match.format === 'doubles';
	const side = viewpoint(match);
	const [mine, theirs] = side === 'a' ? [match.teamA, match.teamB] : [match.teamB, match.teamA];
	const names = (team: Team) =>
		team.players.map((player) => (player.code === own ? 'You' : player.displayName)).join(' and ');
	const teams = doubles
		? [
				{ label: 'Your team', names: names(mine) },
				{ label: 'Other team', names: names(theirs) }
			]
		: [
				{ label: 'You', names: mine.players.map((player) => player.displayName).join(' and ') },
				{ label: 'The other player', names: names(theirs) }
			];
	const [us, them] = doubles ? ['your team', 'other team'] : ['you', 'the other player'];
	const won = games.filter((game) => game.yours > game.theirs).length;
	const lost = games.filter((game) => game.theirs > game.yours).length;
	const winner = doubles ? ['Your team', 'The other team'] : ['You', 'The other player'];
	const result =
		won > lost
			? `${winner[0]} won, ${gameCount(won)} to ${lost}.`
			: lost > won
				? `${winner[1]} won, ${gameCount(lost)} to ${won}.`
				: doubles
					? `Each team won ${gameCount(won)}.`
					: `You each won ${gameCount(won)}.`;
	return {
		heading: `${formatName(match.format)}. ${formatLongDate(match.playedOn)}.`,
		source: sourceLine(match),
		teams,
		games: games.map(
			(game, index) => `Game ${index + 1}: ${us} ${game.yours}, ${them} ${game.theirs}`
		),
		result
	};
}

function sourceLine(match: Match): string | null {
	if (match.event) return `Played at ${match.event.name}.`;
	if (match.club) return `Recorded for ${match.club.name}.`;
	const app = sentBy(match);
	if (app) return `${app.line}.`;
	if (!isSelfReported(match) || !match.viewerSide || !match.confirmedBySide) return null;
	if (match.confirmedBySide[otherSide(match.viewerSide)]) {
		return match.format === 'doubles'
			? 'The other team confirmed this score already.'
			: 'The other player confirmed this score already.';
	}
	return match.confirmedBySide[match.viewerSide] ? null : 'No one has confirmed this score yet.';
}

/**
 * Why the player can't correct this match, in the correction page's words, or null when they can.
 * Checked in the correction page's order: the event, the app, the club, then a hidden player.
 */
export function cannotCorrectReason(match: Match): string | null {
	if (canCorrect(match)) return null;
	if (match.event) return CORRECT_EVENT_NOTE;
	if (match.sentByApp) return CORRECT_APP_NOTE;
	if (match.club) return CORRECT_CLUB_NOTE;
	if (match.viewerSide && [...match.teamA.players, ...match.teamB.players].some((p) => !p.code)) {
		return CORRECT_HIDDEN_NOTE;
	}
	return null;
}

/**
 * What happens next after a confirm, in the standard view's words for the match as the API
 * answered it. `counts` is `countsNow(updated)`: the words say the match counts only then.
 */
export function confirmedText(
	updated: Match,
	hold: HoldState | undefined,
	counts: boolean
): string {
	if (counts) return matchStatusCopy(updated, hold).text;
	if (hold) return matchStatusCopy(updated, hold).text;
	if (updated.status !== 'confirmed') return matchStatusCopy(updated).text;
	return awaitsTeams(updated)
		? 'The match is rated once a player on each team confirms this score.'
		: 'Thanks for checking the score.';
}

/** What a dispute did, and how it ends. */
export function disputedText(match: Match): string {
	const ends = match.event === null ? DISPUTE_ENDS : DISPUTE_ENDS_EVENT;
	return `The match is now marked as disputed, so it doesn't count for now. ${ends}`;
}

/** What happens after a correction is sent. */
export function fixSentText(match: Match): string {
	return match.format === 'doubles'
		? 'The other team will be asked to check it.'
		: 'The other player will be asked to check it.';
}
