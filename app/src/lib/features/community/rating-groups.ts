import {
	GROUP_WITHHELD,
	valueAxis,
	type ChartColumn,
	type ChartRow,
	type ChartState,
	type ChartUnlockProps,
	type ValueAxis
} from '#lib/ui/chart/index.js';
import { MATCH_CHART_MISSING, dateText, list } from './match-charts.js';
import type { CommunityInsightsOut, RatingGroup, RatingGroups } from './types.js';

/**
 * The words, rows and tables for "Ratings by age and gender" (frontend#801). Every rating and size
 * is printed as the API sent it. Nothing here works out a difference, a share or a total, and no
 * text says that age or gender causes a rating.
 */

export const GROUPS_TITLE = 'Ratings by age and gender';
/** When the API sends neither chart for the picked format. It doesn't mean too few players. */
export const GROUPS_EMPTY = "These charts aren't available right now.";
export const GROUPS_HOW_TO_READ =
	"The line in each bar is the median: about half of the group's players are rated at or under it. The bar covers the middle half of the group's players. A difference between groups doesn't mean that age or gender causes it.";
export const GROUPS_NOTE =
	'Numbers are rounded and updated once a month. The charts count players aged 18 or older who appear in rankings and have a settled rating. An age group with too few players is joined with the one next to it, so the age groups can change.';

/** The two charts, in the order of the page. */
export const GROUP_CHARTS: readonly { by: RatingGroups['by']; title: string }[] = [
	{ by: 'age', title: 'By age' },
	{ by: 'gender', title: 'By gender' }
];

const KINDS: ReadonlyMap<string, RatingGroups['by']> = new Map([
	['ratings_by_age', 'age'],
	['ratings_by_division', 'gender']
]);
/** Age groups merge, so they have no list like this: their names are text to print. */
const DIVISIONS: ReadonlyMap<string, string> = new Map([
	['mens', "Men's division"],
	['womens', "Women's division"]
]);

/** A rating as the API rounds it, to one decimal: "3.0". */
export const ratingText = (rating: number) => rating.toFixed(1);

function toGroup(
	by: RatingGroups['by'],
	{
		name,
		size,
		median,
		middle_low: low,
		middle_high: high
	}: CommunityInsightsOut['charts'][number]['groups'][number]
): RatingGroup {
	if (size === null || median === null || low === null || high === null) {
		throw new Error('A rating group needs its size, its median and both ends of its middle half.');
	}
	return {
		name: by === 'gender' ? (DIVISIONS.get(name) ?? name) : name,
		size,
		median,
		low,
		high
	};
}

/**
 * The charts by age and by gender, one per format. A published one with no groups has nothing to
 * show, so it is left out like one that has no release. Throws for one of these the page can't
 * read, and never looks at the other charts, so a broken one of those doesn't break this.
 */
export function toRatingGroups(dto: CommunityInsightsOut): RatingGroups[] {
	return dto.charts
		.flatMap((chart) => {
			const by = KINDS.get(chart.chart);
			if (!by) return [];
			if (chart.rating_format === null) throw new Error('A chart of ratings needs its format.');
			return [
				{
					by,
					format: chart.rating_format,
					sparse: chart.status === 'sparse',
					releasedOn: chart.released_on,
					demonstration: chart.demonstration,
					note: chart.note,
					groups: chart.groups.map((group) => toGroup(by, group))
				}
			];
		})
		.filter((chart) => chart.sparse || chart.groups.length > 0);
}

export function groupsState(chart: RatingGroups | undefined): ChartState {
	if (!chart) return 'empty';
	return chart.sparse ? 'sparse' : 'full';
}

/** The medians in one sentence, which takes no side. None for a sparse chart. */
export function groupsSummary({ by, format, groups }: RatingGroups): string | undefined {
	if (groups.length === 0) return;
	const known = [...DIVISIONS.values()];
	if (by === 'gender' && groups.every(({ name }) => known.includes(name))) {
		const each = groups.map(
			({ name, median }) => `${ratingText(median)} in the ${name.toLowerCase()}`
		);
		return `The median ${format} rating is ${list(each)}.`;
	}
	const medians = groups.map(({ median }) => median);
	const low = Math.min(...medians);
	const high = Math.max(...medians);
	if (low === high) {
		const every = by === 'age' ? 'every age group' : 'every group';
		return `The median ${format} rating is ${ratingText(low)} in ${every}.`;
	}
	const at = (value: number) => {
		const names = groups.filter(({ median }) => median === value).map(({ name }) => name);
		return `${ratingText(value)} (${list(names)})`;
	};
	return `The median ${format} rating runs from ${at(low)} to ${at(high)}.`;
}

/** The table, in the same order as the bars. */
export function groupsTable({ by, format, groups }: RatingGroups): {
	caption: string;
	columns: ChartColumn[];
	rows: ChartRow[];
} {
	return {
		caption: `OPEN players' ${format} ratings by ${by}`,
		columns: [
			{ key: 'group', label: by === 'age' ? 'Age' : 'Division' },
			{ key: 'players', label: 'Players', align: 'end' },
			{ key: 'median', label: 'Median', align: 'end' },
			{ key: 'middle', label: 'Middle half', align: 'end' }
		],
		rows: groups.map(({ name, size, median, low, high }) => ({
			key: name,
			cells: [name, size, ratingText(median), `${ratingText(low)} to ${ratingText(high)}`]
		}))
	};
}

/** When the chart was made, and who is left out. The API words that for the chart by gender. */
export function groupsNote({ by, sparse, releasedOn, note }: RatingGroups): string {
	const day = `As of ${dateText(releasedOn)}.`;
	if (sparse) return day;
	if (by === 'gender') return note ? `${day} ${note}` : day;
	return `${day} Age is as of January 1, ${releasedOn.slice(0, 4)}. Players who hide their age are left out.`;
}

/** What a missing or sparse chart says. The API never says which group was short. */
export function groupsUnlock(chart: RatingGroups | undefined): ChartUnlockProps {
	return { text: chart ? GROUP_WITHHELD : MATCH_CHART_MISSING };
}

/** The rating axis. It need not start at 0: a bar shows where the ratings are, not how many. */
export function groupsAxis({ groups }: RatingGroups): ValueAxis {
	return valueAxis(
		groups.flatMap(({ low, median, high }) => [low, median, high]),
		[0.5, 1, 2]
	);
}
