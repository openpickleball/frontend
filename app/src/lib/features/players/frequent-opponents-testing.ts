/** Helpers for the frequent opponents tests: made-up players and records, and a loaded view. */
import { buildCode } from '#lib/domain/index.js';
import { FrequentOpponentsView } from './frequent-opponents.svelte.js';
import { VIEWER_CODE, winLoss } from './partner-stats-testing.js';
import type { FrequentOpponent, FrequentOpponents } from './types.js';

const none = winLoss(0, 0, 0);

export function met(
	code: string | null,
	displayName: string,
	more: Partial<FrequentOpponent> = {}
): FrequentOpponent {
	const overall = more.overall ?? winLoss(2, 1, 3);
	return {
		opponent: { code, displayName },
		overall,
		singles: none,
		doubles: overall,
		lastMetOn: code === null ? null : '2026-06-08',
		...more
	};
}

export const KIT = buildCode('player', 'T6BZ0NQ');
export const OREN = buildCode('player', '9HJD3XK');

/** Two players, then the merged item, as the backend orders them. Kit's record has a level match. */
export const OPPONENTS: FrequentOpponents = {
	state: 'ready',
	minimum: 3,
	needed: 0,
	opponents: [
		met(KIT, 'Kit Ashdown', {
			overall: winLoss(1, 2, 4),
			singles: winLoss(1, 0, 1),
			doubles: winLoss(0, 2, 3)
		}),
		met(OREN, 'Oren Quill', { lastMetOn: '2025-11-30' }),
		met(null, 'Inactive player', { overall: winLoss(3, 2, 5) })
	]
};

export const SPARSE: FrequentOpponents = {
	state: 'sparse',
	minimum: 3,
	needed: 2,
	opponents: []
};
export const EMPTY: FrequentOpponents = { state: 'empty', minimum: 3, needed: 3, opponents: [] };

/** `count` made-up opponents, most matches first. */
export function manyOpponents(count: number): FrequentOpponents {
	const random = ['A2B3C4D', 'E5F6G7H', 'J8K9M2N', 'P3Q4R5S', 'T6V7W8X', 'Y9Z2A3B', 'C4D5E6F'];
	return {
		...OPPONENTS,
		opponents: Array.from({ length: count }, (_, index) =>
			met(buildCode('player', random[index]), `Opponent ${index + 1}`, {
				overall: winLoss(count - index, 3, count - index + 3)
			})
		)
	};
}

/** A view that has loaded `value`: an answer, `null` for a 404, an error, or `'loading'`. */
export async function loadedOpponents(
	value: FrequentOpponents | null | Error | 'loading'
): Promise<FrequentOpponentsView> {
	const view = new FrequentOpponentsView(async () => {
		if (value === 'loading') return new Promise<never>(() => {});
		if (value instanceof Error) throw value;
		return value;
	});
	const loading = view.load(VIEWER_CODE);
	if (value !== 'loading') await loading;
	return view;
}
