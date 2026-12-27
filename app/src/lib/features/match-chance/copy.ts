/**
 * Every string of the feature. The answer is always called an estimate, and no word comes from
 * betting. The API's own `note` isn't shown: a prediction's uses some, and a score's doesn't say pilot
 * ratings.
 */
import {
	AGREEMENTS_REQUIRED,
	MFA_REQUIRED,
	failureAdvice,
	waitText,
	type AppError
} from '#lib/api/index.js';
import { EVENT_KIND_LABELS } from '#lib/domain/index.js';
import { FORMAT_LABELS, formatDelta } from '#lib/features/players/index.js';
import { RATING_KIND } from '#lib/ui/demonstration-badge/index.js';
import type { ChanceFormat, MatchChance } from './services.js';
import type { Pairing } from './even-teams.js';
import type { ScoreChange, ScoreKind } from './score-change.js';

/** The page's name, its link and its button. */
export const PAGE_NAME = 'Check your chance';

export const LINK_TITLE = 'Your chance in a match';
export const LINK_TEXT = "Pick who's playing to see an estimate of your team's chance to win.";

export const FORM_TITLE = "Who's playing?";
export const TEAM = 'Your team';
export const OPPONENTS = 'Opponents';

export const LABELS = {
	you: 'Your OPEN Code',
	partner: 'Your partner: name or OPEN Code',
	opponent: 'Your opponent: name or OPEN Code',
	first: 'First opponent: name or OPEN Code',
	second: 'Second opponent: name or OPEN Code'
} as const;

/** Under an empty slot after a press. */
export const PICK = {
	partner: 'Pick your partner.',
	opponent: 'Pick your opponent.',
	first: 'Pick your first opponent.',
	second: 'Pick your second opponent.'
} as const;
export const TWICE = 'This player is already in the match.';

export const OPENING = 'Checking if estimates are available…';
export const CHECKING = 'Working out the estimate…';
export const OFF = "Estimates aren't available yet.";

export const READY_TITLE = 'Your estimated chance';
export const SPARSE_TITLE = 'No estimate yet';

export function chanceSentence(format: ChanceFormat, percent: number): string {
	const who = format === 'singles' ? 'You have' : 'Your team has';
	return `${who} an estimated ${percent}% chance to win.`;
}

export function gameSentence({
	bestOf,
	gameTarget,
	winBy
}: Pick<MatchChance, 'bestOf' | 'gameTarget' | 'winBy'>): string {
	const games = bestOf === 1 ? 'one game' : `the best of ${bestOf} games`;
	return `For ${games} to ${gameTarget}, win by ${winBy}, with side-out scoring.`;
}

const NOTE = `This is an estimate from ${RATING_KIND} ratings, not a promise. It can change when ratings do.`;
const SINGLES_NOTE = "It hasn't been checked on singles matches yet.";

export function noteSentences(format: ChanceFormat): string {
	return format === 'singles' ? `${NOTE} ${SINGLES_NOTE}` : NOTE;
}

/** On the row of a player with no rating in the format. */
export const noRating = (format: ChanceFormat) => `No ${FORMAT_LABELS[format]} rating yet`;

/** Why there is no estimate: who has no rating, you first. */
export function unratedSentence(
	format: ChanceFormat,
	you: boolean,
	names: readonly string[]
): string {
	const all = you ? ['You', ...names] : [...names];
	const who = all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0];
	const have = you || all.length > 1 ? 'have' : 'has';
	return `${who} ${have} no ${FORMAT_LABELS[format]} rating yet. An estimate needs a rating for every player.`;
}

const FAILED = "We can't estimate this match.";
/** The app's words for a fault on our side. A 422, or a 403 for no known reason, is one here. */
const FAULT = 'Something went wrong on our side. Wait a moment, then try again.';

/** A failed question in words. A 404 never says which player, because the backend doesn't. */
export function problemText(error: AppError): { title: string; text: string } {
	if (error.status === 404) {
		return {
			title: FAILED,
			text: "One of the players can't be found, or their account isn't active. Check who you picked."
		};
	}
	if (error.status === 503) {
		return { title: "Estimates aren't available right now.", text: 'Try again later.' };
	}
	if (error.kind === 'throttled') {
		return {
			title: 'Too many requests in a short time.',
			text: `Try again ${waitText(error.retryAfter ?? null)}.`
		};
	}
	const held = [AGREEMENTS_REQUIRED, MFA_REQUIRED].includes(error.code);
	const ours = error.kind === 'validation' || (error.kind === 'forbidden' && !held);
	return { title: FAILED, text: ours ? FAULT : error.message };
}

/** The even teams page's name, its link and its button (frontend#916). */
export const EVEN_NAME = 'Find even teams';
export const EVEN_LINK_TITLE = 'Even teams';
export const EVEN_LINK_TEXT = 'Pick three players and see which teams would be the most even.';
export const EVEN_INTRO =
	"Pick the three other players. You'll see the three ways to split into two teams, with the most even first.";
/** On the format picker, where Singles is off. */
export const EVEN_FORMAT_HINT = 'Even teams are for doubles';

export const EVEN_LABELS = {
	second: 'Second player: name or OPEN Code',
	third: 'Third player: name or OPEN Code',
	fourth: 'Fourth player: name or OPEN Code'
} as const;
export const EVEN_PICK = {
	second: 'Pick the second player.',
	third: 'Pick the third player.',
	fourth: 'Pick the fourth player.'
} as const;

export const EVEN_TITLE = 'Three ways to split';
export const EVEN_PLAYERS = 'The four players';
export const EACH_PERCENT = "Each percentage is your team's estimated chance to win.";
export const CLOSER = 'The closer to 50%, the more even the teams.';
export const NO_ESTIMATE = 'No estimate';
export const TRY_AGAIN = 'Try again';

export const MISSING_TITLE = "We couldn't get all three estimates.";
/** Every request was answered, so this doesn't say that one failed. */
export const CHANGED_TITLE = "A player's rating changed while we worked this out.";
const CANT_SAY = "So we can't say which teams are the most even.";

/** Under the title when the pairings can't be compared. A wait is named when there is one. */
export function cantSay(error: AppError | null): string {
	if (error?.kind !== 'throttled') return CANT_SAY;
	return `${CANT_SAY} Try again ${waitText(error.retryAfter ?? null)}.`;
}

/** What each group of `byEvenness` is called, and a line for pairings that are equal. */
export function groupWords(sizes: readonly number[]): { label: string; equal: string | null }[] {
	const labels =
		sizes.length === 1
			? ['All equally even']
			: sizes.length === 3
				? ['Most even', 'Next', 'Least even']
				: ['Most even', sizes[1] > 1 ? 'Less even' : 'Least even'];
	return sizes.map((size, index) => ({
		label: labels[index],
		equal:
			size > 1
				? `${size === 3 ? 'All three' : 'These two'} are equally even, after rounding to a whole percent.`
				: null
	}));
}

/** The most even teams in words, for a screen reader. `best` is the first group. */
export function evenSentence(best: readonly Pairing[], nameOf: (code: string) => string): string {
	if (best.length === 3) return 'By our estimates, all three ways to split are equally even.';
	const teams = best.map(({ partner }) => `you and ${nameOf(partner)}`);
	if (best.length === 2) {
		return `By our estimates, two ways to split are equally even: ${teams[0]}, or ${teams[1]}.`;
	}
	const [{ opponents, winPercent }] = best;
	return `The most even teams are ${teams[0]} against ${opponents.map(nameOf).join(' and ')}. ${chanceSentence('doubles', winPercent!)}`;
}

/** Trying a score on Check your chance (frontend#806). */
export const SCORE_TITLE = 'Try a score';
export const SCORE_BUTTON = 'See the change';
export const SCORE_CHECKING = 'Working out the change…';
export const SCORE_OFF = "Trying a score isn't available right now.";

export const scoreIntro = (format: ChanceFormat) =>
	`Enter a final score to see an estimate of how it would change your ${FORMAT_LABELS[format]} rating.`;

export const KIND_LABEL = 'Kind of match';
/** The first choice, which is none. The kind is never assumed. */
export const KIND_NONE = 'Choose one';
export const KIND_HINT = 'A tournament counts most and a self-reported match counts least.';
export const KIND_MISSING = 'Choose the kind of match.';
export const KIND_LABELS: Record<ScoreKind, string> = {
	...EVENT_KIND_LABELS,
	self_reported: 'Self-reported'
};
const KIND_MATCHES: Record<ScoreKind, string> = {
	tournament: 'a tournament match',
	league: 'a league match',
	rec_verified: 'a verified rec play match',
	self_reported: 'a self-reported match'
};

/** Over each column of scores, and in the names of its boxes, as in the record form. */
export const SCORE_WORDS = {
	columnA: 'You',
	columnB: 'Opponents',
	pointsA: "your team's points",
	pointsB: "opponents' points"
} as const;

export const CHANGE_TITLE = 'Your estimated change';
export const NO_CHANGE = 'No change';

export function changeTitle(outcome: ScoreChange['outcome']): string {
	if (outcome === 'estimated') return CHANGE_TITLE;
	return outcome === 'unrated' ? SPARSE_TITLE : NO_CHANGE;
}

/** True for a change that two decimals would write as 0.00. */
const tooSmall = (change: number) => change !== 0 && formatDelta(change) === '0.00';

/** The change as sent, large: "+0.02", "−0.02", "Under 0.01" or "No change". */
export function changeFigure(change: number): string {
	if (change === 0) return NO_CHANGE;
	return tooSmall(change) ? 'Under 0.01' : formatDelta(change);
}

export function changeSentence(format: ChanceFormat, change: number): string {
	const by = tooSmall(change) ? 'less than 0.01' : formatDelta(change).slice(1);
	const does = change === 0 ? 'stay the same' : `go ${change > 0 ? 'up' : 'down'} by ${by}`;
	return `By our estimate, your ${FORMAT_LABELS[format]} rating would ${does}.`;
}

/** The score and the match it was for, as the backend read them. */
export function askedSentence({ games, kind, bestOf, gameTarget, winBy }: ScoreChange): string {
	const scores = games.map(({ teamA, teamB }) => `${teamA}–${teamB}`).join(', ');
	const length = bestOf === 1 ? 'one game' : `best of ${bestOf} games`;
	return `For ${scores} in ${KIND_MATCHES[kind]}, ${length} to ${gameTarget}, win by ${winBy}, with side-out scoring.`;
}

const CHANGE_NOTE = `This is an estimate from ${RATING_KIND} ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too.`;
const BOTH_CONFIRM = 'It assumes that both teams confirm the match.';

export function changeNote(format: ChanceFormat, kind: ScoreKind): string {
	return [
		CHANGE_NOTE,
		...(kind === 'self_reported' ? [BOTH_CONFIRM] : []),
		...(format === 'singles' ? [SINGLES_NOTE] : [])
	].join(' ');
}

/** The app couldn't tell who is signed in. A score's own words don't fit, so the shared ones. */
export function accountProblem(error: AppError): { title: string; text: string } {
	return { title: FAILED, text: failureAdvice(error.kind) };
}

/** A failed try in words. OPEN tries one score at a time, so a 503 is ordinary and soon over. */
export function scoreProblem(error: AppError): { title: string; text: string } {
	if (error.status !== 503) return problemText(error);
	return {
		title: "We can't try a score right now.",
		text: 'Someone else may be trying one, or ratings are being recalculated. Try again in a moment.'
	};
}
