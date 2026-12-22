import type { ChartColumn, ChartRow } from '#lib/ui/chart/index.js';
import { formatMatchesPlayed } from './ratings.js';
import type { Activity, ActivityDay } from './types.js';

/**
 * The words and the layout of "When you play" on your own Insights page (frontend#790), all from
 * the days the backend sent. A date here is a calendar date with no time, so every step works in
 * whole UTC days and no time zone moves one.
 */

export const ACTIVITY_TITLE = 'When you play';
export const ACTIVITY_CAPTION = 'Days you played in the last year';
export const ACTIVITY_COLUMNS: readonly ChartColumn[] = [
	{ key: 'date', label: 'Date' },
	{ key: 'matches', label: 'Matches', align: 'end' }
];
export const ACTIVITY_EMPTY = {
	text: 'You have no matches that count in the last year.',
	unlock: 'The calendar starts with the next one.'
};
export const ACTIVITY_SPARSE_UNLOCK =
	'Your busiest day of the week shows once you have played on more days.';

/** How full a day's mark is: no match, 1, 2 or 3, and 4 or more. */
export type ActivityLevel = 'none' | 'one' | 'few' | 'many';

export function activityLevel(matches: number): ActivityLevel {
	if (matches < 1) return 'none';
	if (matches === 1) return 'one';
	return matches < 4 ? 'few' : 'many';
}

/** The part of the range the calendar draws. `weeks` is its columns. */
export type ActivityWindow = { months: 3 | 6 | 12; start: string; end: string; weeks: number };

export type ActivityCell = { date: string; level: ActivityLevel; column: number; row: number };

export type MonthLabel = { text: string; column: number };

/** The least width of a week that keeps the four marks easy to tell apart, in pixels. */
export const MIN_WEEK = 11;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = [
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday',
	'Sunday'
] as const;

// Whole days since 1 January 1970, which was a Thursday.
const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const dateOf = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
/** 0 for Monday to 6 for Sunday. */
const weekday = (day: number): number => (((day + 3) % 7) + 7) % 7;
/** The Monday of the day's week, as a day number. */
const monday = (day: number): number => day - weekday(day);

/** The first day of the last `months` months up to `end`: the day after the same day back then. */
function monthsBack(end: string, months: number): number {
	const [year, month, day] = end.split('-').map(Number);
	const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
	return Date.UTC(year, month - 1 - months, Math.min(day, lastDay)) / DAY_MS + 1;
}

/** The most months, of 12, 6 and 3, that fit in `width` pixels. Three when none does. */
export function activityWindow({ start, end }: Activity, width: number): ActivityWindow {
	const [first, last] = [dayNumber(start), dayNumber(end)];
	const draw = (months: ActivityWindow['months']): ActivityWindow => {
		const from = months === 12 ? first : Math.max(first, monthsBack(end, months));
		const weeks = (monday(last) - monday(from)) / 7 + 1;
		return { months, start: dateOf(from), end, weeks };
	};
	const fits = (drawn: ActivityWindow) => drawn.weeks * MIN_WEEK <= width;
	return [draw(12), draw(6)].find(fits) ?? draw(3);
}

/** One mark for each day of the window: a column per week and a row per weekday, from Monday. */
export function activityCells({ days }: Activity, window: ActivityWindow): ActivityCell[] {
	const played = new Map(days.map((day) => [day.date, day.matches]));
	const [first, last] = [dayNumber(window.start), dayNumber(window.end)];
	return Array.from({ length: last - first + 1 }, (_, index) => {
		const day = first + index;
		const date = dateOf(day);
		return {
			date,
			level: activityLevel(played.get(date) ?? 0),
			column: (monday(day) - monday(first)) / 7,
			row: weekday(day)
		};
	});
}

const MONTH_FORMAT = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

/** Each month's name at the week that holds its first day, or at the window's first week. */
export function monthLabels(window: ActivityWindow): MonthLabel[] {
	const [first, last] = [dayNumber(window.start), dayNumber(window.end)];
	const labels: MonthLabel[] = [];
	for (let day = first; day <= last; day++) {
		const date = new Date(day * DAY_MS);
		if (day !== first && date.getUTCDate() !== 1) continue;
		labels.push({ text: MONTH_FORMAT.format(date), column: (monday(day) - monday(first)) / 7 });
	}
	return labels;
}

/**
 * Where each month's name goes when a week is `pitch` pixels wide, a name takes up to `name` and
 * two names need a `gap` between them. The newest month moves back inside `width` when it has only
 * just begun, or is left out when it would then touch the one before. Of any other two that would
 * touch, the earlier is left out.
 */
export function placeMonths(
	labels: readonly MonthLabel[],
	{ pitch, name, gap, width }: { pitch: number; name: number; gap: number; width: number }
): { text: string; x: number }[] {
	const wanted = labels.map(({ text, column }) => ({ text, x: column * pitch }));
	const newest = wanted.at(-1);
	const edge = width - name;
	if (newest && newest.x > edge) {
		const before = wanted.at(-2);
		if (before && before.x + name + gap > edge) wanted.pop();
		else newest.x = Math.max(0, edge);
	}
	const placed: { text: string; x: number }[] = [];
	for (const label of wanted.toReversed()) {
		if (placed.length === 0 || label.x + name + gap <= placed[0].x) placed.unshift(label);
	}
	return placed;
}

/** The days of the week with the most matches, Monday first. */
function busiestDays(days: readonly ActivityDay[]): string[] {
	const totals = WEEKDAYS.map(() => 0);
	for (const day of days) totals[weekday(dayNumber(day.date))] += day.matches;
	const most = Math.max(...totals);
	return WEEKDAYS.filter((_, index) => totals[index] === most);
}

/**
 * "You played on 24 days in the last year. Busiest day: Wednesday." for two days or more. Two tied
 * days are both named. With three or more, no day stands out, so none is.
 */
export function activitySummary({ days }: Activity): string {
	const played = `You played on ${days.length} days in the last year.`;
	const busiest = busiestDays(days);
	if (busiest.length > 2) return played;
	return `${played} Busiest ${busiest.length === 1 ? 'day' : 'days'}: ${busiest.join(' and ')}.`;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});
const formatDay = (date: string): string => DATE_FORMAT.format(dayNumber(date) * DAY_MS);

/** "You played on 1 day in the last year: 8 Nov 2026, 1 match." */
export function sparseText({ date, matches }: ActivityDay): string {
	return `You played on 1 day in the last year: ${formatDay(date)}, ${formatMatchesPlayed(matches)}.`;
}

/**
 * What the calendar leaves out, and how much of the year it draws when that is not all of it. It
 * doesn't say that it shows matches that count: a player's own report that an organizer or an app
 * confirmed is in it, and is not rated until a player on each team confirms it.
 */
export function activityNote({ days }: Activity, window: ActivityWindow): string {
	const lines = [
		'Pending, disputed, voided and on hold matches are left out.',
		'Singles and doubles are counted together.'
	];
	if (window.months < 12) {
		lines.push(`The calendar shows the last ${window.months} months.`);
		// Dates in this form sort as text.
		if (!days.some((day) => day.date >= window.start)) {
			lines.push('You have no matches that count in these months.');
		}
	}
	return lines.join(' ');
}

/** The table's rows, one for each day played, newest first: "Sun 8 Nov 2026", "1". */
export function activityRows({ days }: Activity): ChartRow[] {
	return days.toReversed().map(({ date, matches }) => ({
		key: date,
		cells: [`${WEEKDAYS[weekday(dayNumber(date))].slice(0, 3)} ${formatDay(date)}`, String(matches)]
	}));
}
