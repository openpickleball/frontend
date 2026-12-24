/**
 * The words of "Milestones" (frontend#919) and its share cards. Every number is as sent, and the app
 * lists no steps, because the backend may change them. A milestone counts something you did: nothing
 * is awarded or ranked, so no text says badge, achievement, level or points.
 */
import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import { statSpec, type ShareCard } from './share-card.js';
import type { Milestone, MilestoneKind, Milestones, UpcomingMilestone } from './types.js';

export const MILESTONES_TITLE = 'Milestones';
export const MILESTONES_INTRO = 'Singles and doubles are counted together.';
/** What can happen to one shown before. The app can't know that it did, so it never says so. */
export const MILESTONES_NOTE =
	'A milestone can change or go away when a match is voided or added later.';

/** What each kind counts: for a number of 1, then for any other. */
const COUNTED: Readonly<Record<MilestoneKind, readonly [string, string]>> = {
	matches: ['match', 'matches'],
	win_streak: ['win', 'wins in a row'],
	partners: ['partner', 'different partners'],
	opponents: ['opponent', 'different opponents']
};

const counted = ({ kind, target }: Pick<Milestone, 'kind' | 'target'>) =>
	COUNTED[kind][target === 1 ? 0 : 1];

/** Whether the app has words for this kind. A newer backend may send others. */
export const isKnownKind = (kind: string): kind is MilestoneKind => Object.hasOwn(COUNTED, kind);

/** "10 matches", "3 wins in a row". */
export const milestoneName = (milestone: Pick<Milestone, 'kind' | 'target'>) =>
	`${milestone.target} ${counted(milestone)}`;

const wins = (count: number) => `${count} ${count === 1 ? 'win' : 'wins'}`;

/** How far away the next one is. For wins in a row the count is the run now, never the best run. */
export function nextLine({ kind, count, needed }: UpcomingMilestone): string {
	if (kind === 'win_streak') {
		return count === 0
			? `${wins(needed)} to go.`
			: `Your run now is ${wins(count)}, ${needed} to go.`;
	}
	return count === 0 ? `${needed} to go.` : `${count} so far, ${needed} to go.`;
}

const matchesThatCount = (count: number, more = '') =>
	`${count} ${more}${count === 1 ? 'match that counts' : 'matches that count'}`;

/** What an empty or sparse answer says. The backend sends no sparse one while the minimum is 1. */
export const milestonesUnlock = ({ state, minimum, needed }: Milestones): ChartUnlockProps => ({
	text: 'No milestones yet.',
	unlock:
		state === 'sparse'
			? `Play ${matchesThatCount(needed, 'more ')}, and your first one shows here.`
			: `Your first one shows here after ${matchesThatCount(minimum)}.`
});

/** One milestone's card. It counts matches, so it has no Demonstration label, and it has no date. */
export function milestoneCard({ kind, target }: Pick<Milestone, 'kind' | 'target'>): ShareCard {
	const name = milestoneName({ kind, target });
	return {
		title: `Share your milestone: ${name}`,
		fileName: `open-milestone-${kind.replaceAll('_', '-')}-${target}.png`,
		text: `I reached a milestone on OPEN: ${name}.`,
		spec: (player) =>
			statSpec(player, {
				kicker: 'Milestone',
				figure: String(target),
				caption: counted({ kind, target })
			})
	};
}
