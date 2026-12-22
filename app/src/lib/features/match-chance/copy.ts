/**
 * Every string of the feature. The answer is always called an estimate, and no word comes from
 * betting. The API's own `note` isn't shown, because it uses some.
 */
import { AGREEMENTS_REQUIRED, MFA_REQUIRED, waitText, type AppError } from '#lib/api/index.js';
import { FORMAT_LABELS } from '#lib/features/players/index.js';
import type { ChanceFormat, MatchChance } from './services.js';

/** The page's name, its link and its button. */
export const PAGE_NAME = 'Check your chance';

export const LINK_TITLE = 'Your chance in a match';
export const LINK_TEXT = "Pick who's playing to see an estimate of your team's chance to win.";

export const FORM_TITLE = "Who's playing?";
export const TEAM = 'Your team';
export const OPPONENTS = 'Opponents';
export const YOU = 'You';
export const OPPONENT = 'Your opponent';

export const LABELS = {
	you: 'Your OPEN code',
	partner: 'Your partner: name or OPEN code',
	opponent: 'Your opponent: name or OPEN code',
	first: 'First opponent: name or OPEN code',
	second: 'Second opponent: name or OPEN code'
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

const NOTE =
	'This is an estimate from demonstration ratings, not a promise. It can change when ratings do.';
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
