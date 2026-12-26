/**
 * Helpers for the partner and head-to-head tests: made-up players and records, and loaders that
 * answer with them.
 */
import { buildCode } from '#lib/domain/index.js';
import { HeadToHeadView, PartnerStatsView } from './partner-stats.svelte.js';
import type {
	HeadToHead,
	PartnerRecord,
	PartnerStats,
	PartnershipResults,
	WinLossRecord
} from './types.js';

/** The signed-in player in these tests. */
export const VIEWER_CODE = buildCode('player', '4RWN8TQ');
/** The profile's player in these tests. */
export const PROFILE_CODE = buildCode('player', '9HJD3XK');

export function winLoss(wins: number, losses: number, matchesPlayed: number): WinLossRecord {
	return { wins, losses, matchesPlayed };
}

export function partner(
	code: string | null,
	displayName: string,
	record: WinLossRecord = winLoss(1, 0, 1)
): PartnerRecord {
	return { partner: { code, displayName }, ...record };
}

/** Three partners: two players, then the "Inactive player" item, as the backend orders them. */
export const PARTNERS: PartnerStats = {
	partners: [
		partner(buildCode('player', 'T6BZ0NQ'), 'Kit Ashdown', winLoss(24, 14, 38)),
		partner(VIEWER_CODE, 'Tamsin Vale', winLoss(5, 3, 8)),
		partner(null, 'Inactive player', winLoss(1, 1, 2))
	]
};

/** Results with an average, over 12 matches unless given. */
export const averaging = (averageDifference: number, matchesCompared = 12): PartnershipResults => ({
	averageDifference,
	matchesCompared,
	needed: 0,
	demonstration: true
});

/** Results under the minimum: `needed` more matches to go. */
export const needing = (needed: number): PartnershipResults => ({
	averageDifference: null,
	matchesCompared: 5 - needed,
	needed,
	demonstration: true
});

/** `manyPartners` with these results, in the same order. */
export const partnersWith = (...results: (PartnershipResults | null)[]): PartnerStats => ({
	partners: manyPartners(results.length).partners.map((item, index) => ({
		...item,
		versusExpected: results[index]
	}))
});

/** `count` made-up partners, most matches first. */
export function manyPartners(count: number): PartnerStats {
	const random = ['A2B3C4D', 'E5F6G7H', 'J8K9M2N', 'P3Q4R5S', 'T6V7W8X', 'Y9Z2A3B', 'C4D5E6F'];
	return {
		partners: Array.from({ length: count }, (_, index) =>
			partner(
				buildCode('player', random[index]),
				`Partner ${index + 1}`,
				winLoss(count - index, 0, count - index)
			)
		)
	};
}

/** From the viewer's side against the profile's player: doubles only. */
export const HEAD_TO_HEAD: HeadToHead = {
	opponent: { code: PROFILE_CODE, displayName: 'Oren Quill' },
	overall: winLoss(7, 5, 12),
	singles: winLoss(0, 0, 0),
	doubles: winLoss(7, 5, 12)
};

/** No match against each other yet. */
export const NO_HEAD_TO_HEAD: HeadToHead = {
	...HEAD_TO_HEAD,
	overall: winLoss(0, 0, 0),
	singles: winLoss(0, 0, 0),
	doubles: winLoss(0, 0, 0)
};

type Answer<T> = T | null | Error | 'loading';

async function answer<T>(value: Answer<T>): Promise<T | null> {
	if (value === 'loading') return new Promise<never>(() => {});
	if (value instanceof Error) throw value;
	return value;
}

/**
 * A partner loader that has loaded `value`: partners, `null` for a 404, or an error to throw. Pass
 * `'loading'` for one that never answers.
 */
export async function loadedPartners(value: Answer<PartnerStats>): Promise<PartnerStatsView> {
	const view = new PartnerStatsView(() => answer(value));
	const loading = view.load(PROFILE_CODE);
	if (value !== 'loading') await loading;
	return view;
}

/** A head-to-head loader that has loaded `value` for `VIEWER_CODE`, as `loadedPartners` does. */
export async function loadedHeadToHead(value: Answer<HeadToHead>): Promise<HeadToHeadView> {
	const view = new HeadToHeadView({ viewer: async () => VIEWER_CODE, fetch: () => answer(value) });
	const loading = view.load(PROFILE_CODE);
	if (value !== 'loading') await loading;
	return view;
}
