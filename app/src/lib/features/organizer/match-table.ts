import type { BadgeVariant } from '#lib/ui/badge/index.js';

export type MatchTableBadge = { label: string; variant: BadgeVariant };

/**
 * One match as `match-table.svelte` draws it, in plain values, so rows that are not recorded yet
 * can use the same table.
 */
export type MatchTableRow = {
	key: string;
	/** Its row number in a results file. The table has a column for it when it is given. */
	row?: number;
	/** Its page, or null when it has none. */
	href: string | null;
	/** The winners' names. With no winner (`decided` false), the first team's. */
	first: string;
	/** The losers' names. With no winner, the second team's. */
	second: string;
	decided: boolean;
	date: string;
	/** The games, with the points of `first` first. */
	scores: string;
	badge: MatchTableBadge;
	/** Badges after the first one. */
	moreBadges?: readonly MatchTableBadge[];
	/** What stands before the teams of a row with no winner. "No winner:" when left out. */
	lead?: string;
	/** Said in words under the row's other values. */
	notes: readonly string[];
};

/** Rows under one heading, or with none when `label` is null. */
export type MatchTableGroup = { label: string | null; rows: MatchTableRow[] };

/** The heading of the matches without a label, when others have one. */
export const NO_LABEL = 'No label';

/**
 * The rows in the order given, under each label in the order it first comes up. `heading` is what
 * the page shows of a label.
 */
export function groupByLabel(
	items: Iterable<readonly [label: string, row: MatchTableRow]>,
	heading: (label: string) => string = (label) => label
): MatchTableGroup[] {
	const rows = new Map<string, MatchTableRow[]>();
	for (const [label, row] of items) {
		const group = rows.get(label);
		if (group) group.push(row);
		else rows.set(label, [row]);
	}
	const labelled = [...rows.keys()].some((label) => label !== '');
	return [...rows].map(([label, group]) => ({
		label: heading(label) || (labelled ? NO_LABEL : null),
		rows: group
	}));
}
