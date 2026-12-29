import { formatPlayedOn } from './ratings.js';
import type { GroupStanding, GroupStandings } from './types.js';

/**
 * The words for your age group and division in "Where you stand" (frontend#1001, backend ADR 0168).
 * The backend compares your rating with a monthly chart and sends a standing or a reason for each
 * group. The app says it in words: it compares nothing, works out no place, gives no number of
 * players, and never makes one standing of the two (hard rule 2).
 */

type Detail = 'age' | 'division';
type Reason = NonNullable<GroupStanding['reason']>;

/** What one group says. `standing` is false for a reason. */
export type GroupPart = { title: string; standing: boolean; text: string; note?: string };

const TITLES: Readonly<Record<Detail, string>> = {
	age: 'In your age group',
	division: 'In your division'
};
const BOTH_TITLE = 'In your age group and division';

/** Under the groups, while one of them has a standing. */
export const GROUPS_NOTE =
	'These compare your rating now with the players counted in a chart that OPEN makes once a month: players aged 18 or older who appear in rankings, show their age or gender to other players, and have a settled rating. Only you can see how you compare with these groups.';

// Maps, so that a value from a newer backend is just missing.
const PLACES: ReadonlyMap<string, string> = new Map<NonNullable<GroupStanding['standing']>, string>(
	[
		['top_25', 'in the top 25% of'],
		['top_50', 'in the top half of'],
		['middle_or_below', 'around or below the middle of']
	]
);

const DIVISIONS: ReadonlyMap<string | null, string> = new Map([
	['mens', "the men's division"],
	['womens', "the women's division"]
]);

const UNAVAILABLE = "This isn't available right now.";

const REASONS: ReadonlyMap<string | null, (detail: Detail, format: string) => string> = new Map<
	Reason,
	(detail: Detail, format: string) => string
>([
	[
		'under_18',
		(detail) =>
			detail === 'age'
				? 'This is for players who were 18 or older on January 1.'
				: 'This is for players aged 18 or older.'
	],
	['not_in_rankings', () => 'This is for players who appear in rankings.'],
	[
		'detail_hidden',
		(detail) =>
			`This is for players who show their ${detail === 'age' ? 'age' : 'gender'} to other players.`
	],
	['not_established', (_, format) => `You need a settled ${format} rating to see this.`],
	[
		'provisional',
		(_, format) =>
			`Your ${format} rating is new or just changed. It can be compared after OPEN's next full recalculation.`
	],
	['not_enough_players', () => 'Not enough players yet to show this without pointing at someone.'],
	['unavailable', () => UNAVAILABLE]
]);

/** The reasons that are about you and not about a group, so one line answers for both. */
const ABOUT_YOU: ReadonlySet<string | null> = new Set<Reason>([
	'not_in_rankings',
	'not_established',
	'provisional'
]);

function part(detail: Detail, one: GroupStanding, format: GroupStandings['format']): GroupPart {
	const title = TITLES[detail];
	const place = one.standing === null ? undefined : PLACES.get(one.standing);
	if (place === undefined) {
		const text = REASONS.get(one.reason)?.(detail, format) ?? UNAVAILABLE;
		return { title, standing: false, text };
	}
	const group =
		detail === 'age' ? `the ${one.group} age group` : (DIVISIONS.get(one.group) ?? 'your division');
	return {
		title,
		standing: true,
		text: `Your ${format} rating is ${place} ${group}.`,
		...(one.releasedOn && {
			note: `Compared with the chart of ${formatPlayedOn(one.releasedOn)}.`
		})
	};
}

/** Your age group, then your division, or one part when the same reason about you answers both. */
export function groupParts({ age, division, format }: GroupStandings): GroupPart[] {
	const first = part('age', age, format);
	if (age.reason === division.reason && ABOUT_YOU.has(age.reason)) {
		return [{ ...first, title: BOTH_TITLE }];
	}
	return [first, part('division', division, format)];
}

/** Whether a group has a standing to show, so there is a rating to label and to explain. */
export const hasStanding = (answer: GroupStandings): boolean =>
	groupParts(answer).some((one) => one.standing);
