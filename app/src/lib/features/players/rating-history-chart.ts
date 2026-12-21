/**
 * Pure helpers for the rating history chart: which formats to offer, one format's changes
 * oldest first, where the line breaks, and the colors of a change and its key.
 * Nothing here works out a rating: the chart plots each change's `value` and shows its `delta`
 * as the backend sent them, colored by its sign only.
 */
import { CHART_TONES, type ChartTone } from '#lib/ui/chart/colors.js';
import type { ChartKeyEntry } from '#lib/ui/chart/chart-key.svelte';
import type { ChartColumn, ChartRow } from '#lib/ui/chart/chart-numbers.svelte';
import { LEVEL_LABELS } from '#lib/ui/reliability-meter/level.js';
import {
	CHANGE_KINDS,
	FORMAT_LABELS,
	FORMAT_ORDER,
	MAIN_FORMATS,
	formatRating,
	formatRecordedAt
} from './ratings.js';
import type { RatingChange, RatingFormat } from './types.js';

// The scales moved to the shared chart parts (frontend#786). Kept here for this chart's callers.
export { scaleLinear, valueAxis, type ValueAxis } from '#lib/ui/chart/scale.js';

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
 * color for none. Same rule as `deltaClass`, and it reads the sign only.
 */
export function pointClass(delta: number | null | undefined): string {
	return CHART_TONES[pointTone(delta)].fill;
}

/** A chart point's tone: `rise`, `fall`, or the line's own `neutral` for no change. */
export function pointTone(delta: number | null | undefined): ChartTone {
	const sign = deltaSign(delta);
	return sign === 0 ? 'neutral' : sign > 0 ? 'rise' : 'fall';
}

/**
 * The key under the chart: one swatch and word per point color. A point with no change takes the
 * line's color, so it needs no entry.
 */
export const CHART_KEY: readonly ChartKeyEntry[] = [
	{ label: 'Rise', swatch: CHART_TONES.rise.swatch },
	{ label: 'Fall', swatch: CHART_TONES.fall.swatch }
];

/** The change a row made, or the kind's title when the backend sent no change ("Recounted"). */
export function changeText(change: RatingChange): string {
	return change.delta === null ? CHANGE_KINDS[change.kind].title : formatDelta(change.delta);
}

/**
 * The reliability levels along the plotted changes, for the chart's caption (frontend#791):
 * "Reliability: New." for one level, or "Reliability: New at first, then Building from 4 Oct
 * 2026, then Reliable from 22 Nov 2026." with the date of the first change at each new level.
 * It reads the level the backend sent with each change and works none out.
 */
export function levelSummary(changes: readonly RatingChange[]): string {
	const steps: RatingChange[] = [];
	for (const change of changes) {
		if (steps.at(-1)?.reliabilityLevel !== change.reliabilityLevel) steps.push(change);
	}
	if (steps.length === 0) return '';
	if (steps.length === 1) return `Reliability: ${LEVEL_LABELS[steps[0].reliabilityLevel]}.`;
	const parts = steps.map((step, index) =>
		index === 0
			? `${LEVEL_LABELS[step.reliabilityLevel]} at first`
			: `${LEVEL_LABELS[step.reliabilityLevel]} from ${formatRecordedAt(step.recordedAt)}`
	);
	return `Reliability: ${parts.join(', then ')}.`;
}

/**
 * The chart's summary (frontend#787), from the plotted changes oldest first: "The Doubles rating
 * was 3.40 on 14 Nov 2026." for one, or the first and last with their dates for more. It picks by
 * position only and says nothing about up or down, so it works nothing out.
 */
export function historySummary(plotted: readonly RatingChange[], format: RatingFormat): string {
	const first = plotted.at(0);
	const last = plotted.at(-1);
	if (!first || !last) return '';
	const was = (row: RatingChange) =>
		`${formatRating(row.value)} on ${formatRecordedAt(row.recordedAt)}`;
	const label = FORMAT_LABELS[format];
	return plotted.length === 1
		? `The ${label} rating was ${was(first)}.`
		: `The ${label} rating was ${was(first)} and ${was(last)}.`;
}

/** The columns of the chart's table behind See the numbers. */
export const HISTORY_COLUMNS: readonly ChartColumn[] = [
	{ key: 'date', label: 'Date' },
	{ key: 'rating', label: 'Rating', align: 'end' },
	{ key: 'change', label: 'Change', align: 'end' },
	{ key: 'reliability', label: 'Reliability' }
];

/**
 * The chart's table (frontend#787): the same changes the chart is drawn from, given oldest first,
 * listed newest first. A removal has no rating and no level, as in All changes.
 */
export function historyTable(rows: readonly RatingChange[]): {
	columns: readonly ChartColumn[];
	rows: ChartRow[];
} {
	return {
		columns: HISTORY_COLUMNS,
		rows: rows
			.map((row, index) => {
				const removed = row.kind === 'removed';
				return {
					key: `${index}-${row.recordedAt}`,
					cells: [
						formatRecordedAt(row.recordedAt),
						removed ? '' : formatRating(row.value),
						changeText(row),
						removed ? '' : LEVEL_LABELS[row.reliabilityLevel]
					]
				};
			})
			.reverse()
	};
}

/**
 * Whether an empty chart may say it starts with the first match that counts (frontend#787): only
 * when the read was complete and the history holds no change at all in what the empty state is
 * about, removals included (a removal means matches counted before). With `format`, that is the
 * picked format; without it, Singles and Doubles.
 */
export function nothingCounted(
	changes: readonly RatingChange[],
	truncated: boolean,
	format?: RatingFormat
): boolean {
	if (truncated) return false;
	return format
		? changes.every((change) => change.format !== format)
		: mainFormatChanges(changes).length === 0;
}
