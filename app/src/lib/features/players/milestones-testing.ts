/** Helpers for the milestones tests: made-up answers, and a loaded view. */
import { MilestonesView } from './milestones-view.svelte.js';
import { VIEWER_CODE } from './partner-stats-testing.js';
import type { Milestone, MilestoneKind, Milestones } from './types.js';

export const reached = (
	kind: MilestoneKind,
	target: number,
	reachedOn = '2026-11-08'
): Milestone => ({ kind, target, reachedOn });

/** Five reached, newest first, and the next one of each kind, closest first. */
export const MILESTONES: Milestones = {
	state: 'ready',
	minimum: 1,
	needed: 0,
	reached: [
		reached('opponents', 10),
		reached('win_streak', 3, '2026-10-30'),
		reached('partners', 5, '2026-10-20'),
		reached('matches', 10, '2026-10-13'),
		reached('matches', 1, '2026-09-17')
	],
	upcoming: [
		{ kind: 'win_streak', target: 5, count: 2, needed: 3 },
		{ kind: 'partners', target: 10, count: 6, needed: 4 },
		{ kind: 'matches', target: 50, count: 17, needed: 33 }
	]
};

/** What a player has after one match, which they won. */
export const FIRST_MATCH: Milestones = {
	state: 'ready',
	minimum: 1,
	needed: 0,
	reached: [reached('matches', 1)],
	upcoming: [
		{ kind: 'win_streak', target: 3, count: 1, needed: 2 },
		{ kind: 'partners', target: 5, count: 0, needed: 5 }
	]
};

export const EMPTY: Milestones = {
	state: 'empty',
	minimum: 1,
	needed: 1,
	reached: [],
	upcoming: []
};
/** The backend sends none while the minimum is 1. The type allows it. */
export const SPARSE: Milestones = { ...EMPTY, state: 'sparse', minimum: 3, needed: 2 };

/** A view that has loaded `value`: an answer, `null` for a 404, an error, or `'loading'`. */
export async function loadedMilestones(
	value: Milestones | null | Error | 'loading'
): Promise<MilestonesView> {
	const view = new MilestonesView(async () => {
		if (value === 'loading') return new Promise<never>(() => {});
		if (value instanceof Error) throw value;
		return value;
	});
	const loading = view.load(VIEWER_CODE);
	if (value !== 'loading') await loading;
	return view;
}
