/**
 * Pure helpers for the rating history chart: which formats to offer, one format's changes
 * oldest first, where the line breaks, the y axis, and the colors of a change and its key.
 * Nothing here works out a rating: the chart plots each change's `value` and shows its `delta`
 * as the backend sent them, colored by its sign only.
 */
import { CHANGE_KINDS, FORMAT_ORDER, MAIN_FORMATS } from './ratings.js';
import type { RatingChange, RatingFormat } from './types.js';

const ORDER = FORMAT_ORDER;

/** A live update or a recount is a point on the line. A removed rating is not. */
export function isPlotted(change: RatingChange): boolean {
	return change.kind !== 'removed';
}

/** The formats with at least one point to plot, in `FORMAT_ORDER`: Singles and Doubles first. */
export function chartFormats(changes: readonly RatingChange[]): RatingFormat[] {
	const plotted = new Set(changes.filter(isPlotted).map((change) => change.format));
	return ORDER.filter((format) => plotted.has(format));
}

/**
 * Only the Singles and Doubles changes (`MAIN_FORMATS`), in the order sent. A profile at
 * `/players/[code]` charts only these: the doubles breakdown is for the player's Ratings tab (a
 * maintainer rule).
 */
export function mainFormatChanges(changes: readonly RatingChange[]): RatingChange[] {
	return changes.filter((change) => MAIN_FORMATS.includes(change.format));
}

/**
 * Oldest first. The backend sends newest first, so changes recorded at the same moment keep the
 * backend's order, reversed.
 */
function oldestFirst(changes: readonly RatingChange[]): RatingChange[] {
	return [...changes]
		.reverse()
		.map((change, index) => ({ change, index, time: Date.parse(change.recordedAt) }))
		.sort((a, b) => a.time - b.time || a.index - b.index)
		.map(({ change }) => change);
}

/**
 * The format the chart opens on, among the changes it is given: always one the player still
 * holds a rating in when there is one among them. A format is current when its newest change did
 * not remove the rating. A profile gives only Singles and Doubles changes, so it can open on a
 * removed singles rating while the player still holds mixed doubles.
 *
 * 1. Singles or Doubles, when one is current: the one whose newest change is newer.
 * 2. Else the format of the newest plotted change in a current format.
 * 3. Else, when a recount removed every rating, the format of the newest plotted change.
 */
export function defaultChartFormat(changes: readonly RatingChange[]): RatingFormat | null {
	const ordered = oldestFirst(changes);
	// The newest change in each format, whatever its kind.
	const newest: Partial<Record<RatingFormat, RatingChange>> = {};
	for (const change of ordered) newest[change.format] = change;
	const current = (format: RatingFormat) => {
		const last = newest[format];
		return last !== undefined && last.kind !== 'removed';
	};
	const plotted = ordered.filter(isPlotted);
	const main = plotted.filter(
		(change) => MAIN_FORMATS.includes(change.format) && current(change.format)
	);
	const rated = plotted.filter((change) => current(change.format));
	return (main.at(-1) ?? rated.at(-1) ?? plotted.at(-1))?.format ?? null;
}

export type ChartSeries = {
	/** Every change in the format, oldest first, removed ones included. For the table. */
	rows: RatingChange[];
	/** The runs of plotted changes, oldest first. A removed change ends a run. */
	segments: RatingChange[][];
};

/** One format's changes for the chart and its table. */
export function chartSeries(changes: readonly RatingChange[], format: RatingFormat): ChartSeries {
	const rows = oldestFirst(changes.filter((change) => change.format === format));
	const segments: RatingChange[][] = [];
	let run: RatingChange[] = [];
	for (const row of rows) {
		if (isPlotted(row)) {
			run.push(row);
		} else if (run.length > 0) {
			segments.push(run);
			run = [];
		}
	}
	if (run.length > 0) segments.push(run);
	return { rows, segments };
}

export type ValueAxis = { min: number; max: number; ticks: number[] };

const STEPS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5];
const MAX_INTERVALS = 4;
/** Room for floating point error, such as 3.35 / 0.05 coming out just under 67. */
const EPSILON = 1e-9;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The y axis for the plotted values: the smallest clean step that spans them in four intervals
 * or fewer, ends on that step, and is never a single line. A scale for drawing, not a rating.
 */
export function valueAxis(values: readonly number[]): ValueAxis {
	const low = Math.min(...values);
	const high = Math.max(...values);
	let step = STEPS[0];
	let min = low;
	let max = high;
	for (step of STEPS) {
		min = Math.floor(low / step + EPSILON) * step;
		max = Math.ceil(high / step - EPSILON) * step;
		if (max - min < step / 2) {
			min -= step;
			max += step;
		}
		if ((max - min) / step <= MAX_INTERVALS + EPSILON) break;
	}
	const count = Math.round((max - min) / step);
	const ticks = Array.from({ length: count + 1 }, (_, i) => round(min + i * step));
	return { min: round(min), max: round(max), ticks };
}

/** A linear map from `domain` onto `range`. An empty domain maps to the middle of the range. */
export function scaleLinear(
	[d0, d1]: readonly [number, number],
	[r0, r1]: readonly [number, number]
): (value: number) => number {
	if (d0 === d1) return () => (r0 + r1) / 2;
	return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/** A change as sent, to two decimals, signed: "+0.04", "−0.05" (a real minus sign) or "0.00". */
export function formatDelta(delta: number): string {
	const text = Math.abs(delta).toFixed(2);
	if (Number(text) === 0) return '0.00';
	return `${delta > 0 ? '+' : '−'}${text}`;
}

/**
 * The text color for a change as sent: green for a rise, red for a fall, the surrounding color for
 * none. The sign and the words stay, so color is never the only cue. It reads the sign only.
 */
export function deltaClass(delta: number | null | undefined): string {
	const sign = deltaSign(delta);
	return sign === 0 ? '' : sign > 0 ? 'text-success' : 'text-danger';
}

/** 1 for a rise, -1 for a fall, 0 for none or a change that rounds to 0.00. */
function deltaSign(delta: number | null | undefined): -1 | 0 | 1 {
	if (delta === null || delta === undefined || Number(Math.abs(delta).toFixed(2)) === 0) return 0;
	return delta > 0 ? 1 : -1;
}

/**
 * The fill for a chart point (frontend#567): green for a rise, red for a fall, and the line's own
 * color for none. Same rule as `deltaClass`, and the point's name still says the signed change.
 */
export function pointClass(delta: number | null | undefined): string {
	const sign = deltaSign(delta);
	return sign === 0 ? 'fill-secondary' : sign > 0 ? 'fill-success' : 'fill-danger';
}

/**
 * The key under the chart: one swatch and word per point color. A point with no change takes the
 * line's color, so it needs no entry.
 */
export const CHART_KEY: readonly { readonly label: string; readonly swatch: string }[] = [
	{ label: 'Rise', swatch: 'bg-success' },
	{ label: 'Fall', swatch: 'bg-danger' }
];

/** The change a row made, or the kind's title when the backend sent no change ("Recounted"). */
export function changeText(change: RatingChange): string {
	return change.delta === null ? CHANGE_KINDS[change.kind].title : formatDelta(change.delta);
}
