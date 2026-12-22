import type { BadgeVariant } from '#lib/ui/badge/index.js';

/**
 * One match as `match-table.svelte` draws it, in plain values, so rows that are not recorded yet
 * can use the same table.
 */
export type MatchTableRow = {
	key: string;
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
	badge: { label: string; variant: BadgeVariant };
	/** Said in words under the row's other values. */
	notes: readonly string[];
};

/** Rows under one heading, or with none when `label` is null. */
export type MatchTableGroup = { label: string | null; rows: MatchTableRow[] };
