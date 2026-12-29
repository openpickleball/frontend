import type { GroupStanding, GroupStandings } from './types.js';

// Made-up answers for the tests of the groups in "Where you stand" (frontend#1001).

/** A standing in this group, compared with the chart of 1 Dec 2026. */
export const stands = (
	standing: GroupStanding['standing'],
	group: string | null
): GroupStanding => ({ standing, group, releasedOn: '2026-12-01', reason: null });

/** No standing, for this reason. */
export const none = (reason: GroupStanding['reason']): GroupStanding => ({
	standing: null,
	group: null,
	releasedOn: null,
	reason
});

export const answer = (
	age: GroupStanding,
	division: GroupStanding,
	more: Partial<GroupStandings> = {}
): GroupStandings => ({ format: 'doubles', age, division, demonstration: true, ...more });

/** A standing in both. */
export const BOTH = answer(stands('middle_or_below', '30 to 39'), stands('top_50', 'womens'));
