import type { ChartColumn, ChartRow, ChartState, ChartUnlockProps } from '#lib/ui/chart/index.js';
import type {
	CommunityInsightsOut,
	MatchChart,
	MatchChartName,
	MatchGroup,
	RoundedCount
} from './types.js';

/**
 * The words, rows and tables for "Matches in OPEN" (frontend#793). Every count is rounded by the
 * API and printed in its words. Nothing here adds counts up, subtracts them or takes a share of
 * them: the result would be wrong, and could give away what the rounding hides. Counts are only
 * compared, which is sound, because a higher rounded count always means more matches.
 */

export const MATCH_CHARTS_TITLE = 'Matches in OPEN';
/** When the API sends none of the charts. It doesn't mean too few matches. */
export const MATCH_CHARTS_EMPTY = "The match charts aren't available right now.";
/** When the API sends the others and not this one. */
export const MATCH_CHART_MISSING = "This chart isn't available right now.";
export const MATCH_CHART_SPARSE = "There aren't enough matches for this chart yet.";
export const MATCH_CHARTS_NOTE =
	'Numbers are rounded down and updated once a week. Pending, disputed, voided and on hold matches are left out. The charts by month and by day count singles and doubles together.';

/** The three charts, in the order of the page. */
export const MATCH_CHARTS: readonly {
	name: MatchChartName;
	title: string;
	/** What the chart and its table show, for a screen reader. */
	caption: string;
	/** The first column of the table. */
	column: string;
}[] = [
	{
		name: 'matches_by_month',
		title: 'Matches by month',
		caption: 'Matches in each month, oldest first',
		column: 'Month'
	},
	{
		name: 'matches_by_weekday',
		title: 'Matches by day of the week',
		caption: 'Matches on each day of the week',
		column: 'Day'
	},
	{
		name: 'matches_by_format',
		title: 'Doubles and singles',
		caption: 'Matches in doubles and in singles',
		column: 'Format'
	}
];

/**
 * A rounded count, as sent. Throws for one with neither or both of its values, and for none at all:
 * only the charts of ratings by age and by division have groups with no count, and those are read in
 * `rating-groups.ts`.
 */
export function toRoundedCount(
	dto: { at_least: number | null; fewer_than: number | null } | null
): RoundedCount {
	if (dto === null || (dto.at_least === null) === (dto.fewer_than === null)) {
		throw new Error('A rounded count needs exactly one of its two values.');
	}
	return { atLeast: dto.at_least, fewerThan: dto.fewer_than };
}

/**
 * The charts this page knows, so the backend can add others. A published chart with no groups has
 * nothing to show, so it is left out like one that has no release. Throws for a broken count.
 */
export function toMatchCharts(dto: CommunityInsightsOut): MatchChart[] {
	return dto.charts
		.flatMap((chart) => {
			const known = MATCH_CHARTS.find(({ name }) => name === chart.chart);
			return known ? [{ name: known.name, chart }] : [];
		})
		.map(({ name, chart }) => ({
			name,
			sparse: chart.status === 'sparse',
			releasedOn: chart.released_on,
			demonstration: chart.demonstration,
			progress: chart.progress && {
				soFar: toRoundedCount(chart.progress.so_far),
				minimum: chart.progress.minimum
			},
			groups: chart.groups.map(({ name, count }) => ({ name, ...toRoundedCount(count) }))
		}))
		.filter((chart) => chart.sparse || chart.groups.length > 0);
}

export function matchChartsState(chart: MatchChart | undefined): ChartState {
	if (!chart) return 'empty';
	return chart.sparse ? 'sparse' : 'full';
}

/** A count in the middle of a sentence: "30 or more", "fewer than 10". */
export function countWords({ atLeast, fewerThan }: RoundedCount): string {
	return atLeast === null
		? `fewer than ${fewerThan?.toLocaleString('en-US')}`
		: `${atLeast.toLocaleString('en-US')} or more`;
}

/** A count on its own: "30 or more", "Fewer than 10". */
export const countLabel = (count: RoundedCount) => countWords(count).replace(/^f/, 'F');

// The API sends calendar dates and months. Format them in UTC, so no time zone moves them.
const DATE = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});
/** "21 Dec 2026", for a calendar date as sent. */
export const dateText = (date: string) => DATE.format(new Date(date));
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const MONTH_SHORT = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', {
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});

const DAYS: ReadonlyMap<string, string> = new Map([
	['monday', 'Monday'],
	['tuesday', 'Tuesday'],
	['wednesday', 'Wednesday'],
	['thursday', 'Thursday'],
	['friday', 'Friday'],
	['saturday', 'Saturday'],
	['sunday', 'Sunday']
]);
/** Doubles comes first wherever the app lists formats. */
const FORMATS: ReadonlyMap<string, string> = new Map([
	['doubles', 'Doubles'],
	['singles', 'Singles']
]);

/** The month of the release, which was not over when the chart was made. */
const isCurrent = (chart: MatchChart, group: MatchGroup) =>
	chart.name === 'matches_by_month' && group.name === chart.releasedOn.slice(0, 7);

/** A group's short and full name. One this page doesn't know keeps the name the API sent. */
function namesOf(chart: MatchChart, { name }: MatchGroup): { short: string; full: string } {
	if (chart.name === 'matches_by_month') {
		if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(name)) return { short: name, full: name };
		const month = new Date(`${name}-01`);
		return { short: MONTH_SHORT.format(month), full: MONTH_YEAR.format(month) };
	}
	if (chart.name === 'matches_by_weekday') {
		const day = DAYS.get(name);
		return { short: day?.slice(0, 3) ?? name, full: day ?? name };
	}
	const format = FORMATS.get(name) ?? name;
	return { short: format, full: format };
}

/** The groups in the order sent, with doubles before singles. */
function ordered(chart: MatchChart): readonly MatchGroup[] {
	if (chart.name !== 'matches_by_format') return chart.groups;
	const known = [...FORMATS.keys()];
	const place = ({ name }: MatchGroup) =>
		known.includes(name) ? known.indexOf(name) : known.length;
	return chart.groups.toSorted((a, b) => place(a) - place(b));
}

/** One bar. `value` is only for its length, and null draws no bar: the words say "Fewer than 10". */
export type CountRow = {
	key: string;
	label: string;
	text: string;
	value: number | null;
	/** The month that was not over. */
	current: boolean;
};

export function chartRows(chart: MatchChart): CountRow[] {
	return ordered(chart).map((group) => {
		const current = isCurrent(chart, group);
		const { short } = namesOf(chart, group);
		return {
			key: group.name,
			label: current ? `${short} so far` : short,
			text: countLabel(group),
			value: group.atLeast,
			current
		};
	});
}

/** The table, in the same order and words as the bars. */
export function chartTable(chart: MatchChart): { columns: ChartColumn[]; rows: ChartRow[] } {
	const column = MATCH_CHARTS.find(({ name }) => name === chart.name)?.column ?? '';
	return {
		columns: [
			{ key: 'group', label: column },
			{ key: 'matches', label: 'Matches', align: 'end' }
		],
		rows: ordered(chart).map((group) => {
			const { full } = namesOf(chart, group);
			return {
				key: group.name,
				cells: [isCurrent(chart, group) ? `${full}, so far` : full, countLabel(group)]
			};
		})
	};
}

/** "May 2026", "May 2026 and June 2026", "May 2026, June 2026, and July 2026". */
export const list = (names: readonly string[]) =>
	names.length > 2 ? `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}` : names.join(' and ');

/** "Most matches are doubles: 240 or more, against 80 or more in singles." */
function formatSummary(chart: MatchChart): string | undefined {
	const [doubles, singles, ...others] = ordered(chart);
	// With any other format, "most" could be false, and the counts can't be added up to find out.
	if (doubles?.name !== 'doubles' || singles?.name !== 'singles' || others.length > 0) return;
	if (doubles.atLeast === singles.atLeast) {
		return `Doubles and singles each have ${countWords(doubles)} matches.`;
	}
	const [more, less] =
		(doubles.atLeast ?? 0) > (singles.atLeast ?? 0) ? [doubles, singles] : [singles, doubles];
	return `Most matches are ${more.name}: ${countWords(more)}, against ${countWords(less)} in ${less.name}.`;
}

/**
 * The chart's main point in one sentence. None for a chart with no groups, such as a sparse one, or
 * with a format the page doesn't know. The months say how many they are, because an older month can
 * have more matches than any of them.
 */
export function chartSummary(chart: MatchChart): string | undefined {
	if (chart.groups.length === 0) return;
	if (chart.name === 'matches_by_format') return formatSummary(chart);
	const byMonth = chart.name === 'matches_by_month';
	const months = `of these ${chart.groups.length} months`;
	const most = Math.max(...chart.groups.map((group) => group.atLeast ?? 0));
	const top = chart.groups.filter((group) => (group.atLeast ?? 0) === most);
	const count = countWords(top[0]);
	if (top.length === chart.groups.length) {
		if (byMonth) return `Each ${months} has ${count} matches.`;
		return `${top[0].atLeast === null ? 'Each' : 'Every'} day has ${count} matches.`;
	}
	const names = list(
		top.map((group) => {
			const { full } = namesOf(chart, group);
			return isCurrent(chart, group) ? `${full} so far` : full;
		})
	);
	if (top.length > 1) {
		return byMonth
			? `The busiest ${months} were ${names}, with ${count} matches each.`
			: `${names} are the busiest days, with ${count} matches each.`;
	}
	if (!byMonth) return `${names} is the busiest day, with ${count} matches.`;
	const verb = isCurrent(chart, top[0]) ? 'is' : 'was';
	return `The busiest ${months} ${verb} ${names}, with ${count} matches.`;
}

/** When the chart was made, and what it covers. */
export function chartNote(chart: MatchChart): string {
	const date = new Date(chart.releasedOn);
	const day = dateText(chart.releasedOn);
	if (chart.sparse) return `As of ${day}.`;
	if (chart.name !== 'matches_by_month') return `Every match so far, as of ${day}.`;
	return `As of ${day}, before the end of ${MONTH.format(date)}.`;
}

/** What a sparse chart says, with the progress as sent. */
export function chartUnlock({ progress }: MatchChart): ChartUnlockProps {
	if (!progress) return { text: MATCH_CHART_SPARSE };
	return {
		text: MATCH_CHART_SPARSE,
		unlock: `It opens at ${progress.minimum.toLocaleString('en-US')} matches.`,
		progress: { atLeast: progress.soFar.atLeast }
	};
}
