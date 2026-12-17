/**
 * The rating history chart's time range (frontend#566): All time, or the last year, 6 months, 3
 * months or month. A range only keeps the changes the backend sent from a date on. Nothing here
 * works out a rating or any other figure.
 */
import { FORMAT_LABELS } from './ratings.js';
import type { RatingChange, RatingFormat } from './types.js';

export type ChartRange = 'all' | '1y' | '6m' | '3m' | '1m';

/** The ranges, longest first: `months` back from now, and `span` for "in the last {span}". */
export const CHART_RANGES: readonly {
	value: ChartRange;
	label: string;
	months: number | null;
	span: string;
}[] = [
	{ value: 'all', label: 'All time', months: null, span: '' },
	{ value: '1y', label: '1 year', months: 12, span: 'year' },
	{ value: '6m', label: '6 months', months: 6, span: '6 months' },
	{ value: '3m', label: '3 months', months: 3, span: '3 months' },
	{ value: '1m', label: '1 month', months: 1, span: 'month' }
];

/** The address parameter that keeps the range on the Insights page. */
export const RANGE_PARAM = 'range';

const entry = (range: ChartRange) => CHART_RANGES.find((item) => item.value === range)!;

/** The range an address names. Anything else, or none, is All time. */
export function parseRange(value: string | null | undefined): ChartRange {
	return CHART_RANGES.find((item) => item.value !== 'all' && item.value === value)?.value ?? 'all';
}

/** `query` (empty, or one such as `?format=singles`) with the range added. All time adds none. */
export function withRange(query: string, range: ChartRange): string {
	if (range === 'all') return query;
	return `${query || '?'}${query ? '&' : ''}${RANGE_PARAM}=${range}`;
}

/**
 * The earliest moment a range keeps: `now` less its whole calendar months, in the device's time
 * zone, at the same time of day, with the day clamped to the end of a shorter month. None for All
 * time.
 */
export function rangeCutoff(range: ChartRange, now: Date): Date | null {
	const months = entry(range).months;
	if (months === null) return null;
	const year = now.getFullYear();
	const month = now.getMonth() - months;
	const last = new Date(year, month + 1, 0).getDate();
	return new Date(
		year,
		month,
		Math.min(now.getDate(), last),
		now.getHours(),
		now.getMinutes(),
		now.getSeconds(),
		now.getMilliseconds()
	);
}

/** The changes recorded on or after the range's cutoff, in the order given. */
export function inRange(
	changes: readonly RatingChange[],
	range: ChartRange,
	now: Date
): RatingChange[] {
	const cutoff = rangeCutoff(range, now);
	if (cutoff === null) return [...changes];
	const from = cutoff.getTime();
	return changes.filter((change) => Date.parse(change.recordedAt) >= from);
}

/**
 * The ranges worth offering for these plotted points, longest first. All time always. A shorter
 * range only when it keeps fewer points than the next longer one, so no two show the same.
 */
export function offeredRanges(plotted: readonly RatingChange[], now: Date): ChartRange[] {
	const offered: ChartRange[] = ['all'];
	let longer = plotted.length;
	for (const { value } of CHART_RANGES.slice(1)) {
		const kept = inRange(plotted, value, now).length;
		if (kept < longer) offered.push(value);
		longer = kept;
	}
	return offered;
}

/**
 * The range the chart shows for a pick: the pick when it is offered, else the shortest offered
 * range longer than it, which keeps the same points.
 */
export function shownRange(picked: ChartRange, offered: readonly ChartRange[]): ChartRange {
	if (offered.includes(picked)) return picked;
	const at = CHART_RANGES.findIndex((item) => item.value === picked);
	const longer = CHART_RANGES.slice(0, at).filter((item) => offered.includes(item.value));
	return longer.at(-1)?.value ?? 'all';
}

/** "No Doubles rating changes in the last month.", for a range that holds no change at all. */
export function rangeEmptyText(format: RatingFormat, range: ChartRange): string {
	return `No ${FORMAT_LABELS[format]} rating changes in the last ${entry(range).span}.`;
}

/**
 * "Nothing to chart in the last month.", for a range that holds a change but no point: only a
 * removal, which is not plotted. Saying no change was recorded would be false then.
 */
export function rangeNothingText(range: ChartRange): string {
	return `Nothing to chart in the last ${entry(range).span}.`;
}
