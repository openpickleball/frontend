/**
 * The words of "Opponents you meet most" (frontend#917), and which format a row's link opens. Every
 * figure is as sent. Nothing here ranks or judges an opponent.
 */
import type { MatchFormat } from '#lib/domain/index.js';
import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import { FORMAT_PARAM } from './format-pick.svelte.js';
import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
import type { FrequentOpponent, FrequentOpponents } from './types.js';

export const OPPONENTS_TITLE = 'Opponents you meet most';

const matches = (count: number, before = '') =>
	`${count} ${before}${count === 1 ? 'match' : 'matches'}`;

/** Under the title. The merged item can't be picked, so on its own it has no second sentence. */
export const opponentsIntro = (opponents: readonly FrequentOpponent[]) =>
	`Singles and doubles are counted together.${
		opponents.some((item) => item.opponent.code !== null)
			? ' Pick a player to compare your record.'
			: ''
	}`;

/** How the matches split and when you last met, or what the merged item is. */
export function opponentNote({ opponent, singles, doubles, lastMetOn }: FrequentOpponent): string {
	if (opponent.code === null) {
		return 'Opponents whose accounts are no longer active, counted together.';
	}
	const split =
		singles.matchesPlayed === 0
			? `All in ${FORMAT_LABELS.doubles}.`
			: doubles.matchesPlayed === 0
				? `All in ${FORMAT_LABELS.singles}.`
				: `${doubles.matchesPlayed} in ${FORMAT_LABELS.doubles}, ${singles.matchesPlayed} in ${FORMAT_LABELS.singles}.`;
	return lastMetOn === null ? split : `${split} Last met ${formatPlayedOn(lastMetOn)}.`;
}

/**
 * The query of a row's link to Compare: the picked format, or the other one when you never met in
 * it, so the link never opens on an empty record. Empty for Doubles, which Compare opens on anyway.
 */
export function compareQuery(item: FrequentOpponent, picked: MatchFormat): string {
	const other = picked === 'doubles' ? 'singles' : 'doubles';
	const format = item[picked].matchesPlayed > 0 ? picked : other;
	return format === 'doubles' ? '' : `?${FORMAT_PARAM}=${format}`;
}

/**
 * What an empty or sparse list says. Empty also covers matches against hidden players only, so it
 * never says that there were none.
 */
export const opponentsUnlock = ({
	state,
	minimum,
	needed
}: FrequentOpponents): ChartUnlockProps => ({
	text: 'No opponent to show yet.',
	unlock:
		state === 'sparse'
			? `Play ${matches(needed, 'more ')} against the opponent you have met most, and they show here.`
			: `An opponent shows here after ${matches(minimum)} against them.`
});
