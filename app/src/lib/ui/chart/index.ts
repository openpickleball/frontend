/**
 * Shared parts for our own SVG charts (frontend#786): no chart library. See "Chart library" in
 * the backend's Insights plan (docs/insights/03-proposal.md) and plans/rating-history-chart/.
 *
 * A chart is a `ChartFrame` holding a `ChartValueAxis`, `ChartXLabels`, a `ChartGuide` and its
 * marks (`ChartLine` and `ChartPoint`, or `ChartBar`), each in a `ChartLink` when it opens a
 * page, an optional `ChartStrip` under the plot, then a `ChartTooltip` and a `ChartKey`.
 * `ChartPointer` follows the pointer and `RovingFocus` the keyboard. Colors come only from
 * `CHART_TONES` and `CHART_CLASSES`, which use the existing tokens.
 *
 * Every chart (frontend#787) has a one-sentence `ChartSummary` above it, the table behind "See the
 * numbers" (`ChartNumbers`, a disclosure under the chart, not a switch) built from the same
 * values, a `ChartUnlock` for its empty and sparse states and, where there is one, a
 * `ChartHowLink`. `ChartSection` puts them in order in a `Section`. `ChartGroup` does the same
 * under an `h3`, for one question in a section that holds several (frontend#788).
 */
export { default as ChartFrame, type ChartPad, type ChartPlot } from './chart-frame.svelte';
export { default as ChartValueAxis } from './chart-value-axis.svelte';
export { default as ChartXLabels, type ChartXLabel } from './chart-x-labels.svelte';
export { default as ChartGuide } from './chart-guide.svelte';
export { default as ChartLine } from './chart-line.svelte';
export { default as ChartPoint, type ChartShape } from './chart-point.svelte';
export { default as ChartBar } from './chart-bar.svelte';
export { default as ChartLink } from './chart-link.svelte';
export { default as ChartTooltip } from './chart-tooltip.svelte';
export { default as ChartKey, type ChartKeyEntry } from './chart-key.svelte';
export { default as ChartStrip, STRIP_HEIGHT, type ChartStripRun } from './chart-strip.svelte';
export { placeWords, stripRuns, type StripMark, type StripRun, type StripWord } from './strip.js';
export { default as ChartSummary } from './chart-summary.svelte';
export { default as ChartNumbers, type ChartColumn, type ChartRow } from './chart-numbers.svelte';
export { default as ChartHowLink } from './chart-how-link.svelte';
export { default as ChartUnlock, type ChartUnlockProps } from './chart-unlock.svelte';
export { default as ChartSection, type ChartState } from './chart-section.svelte';
export { default as ChartGroup } from './chart-group.svelte';
export { COMMUNITY_START, GROUP_WITHHELD, progressText } from './unlock.js';
export { ChartPointer } from './pointer.svelte.js';
export { RovingFocus, roveKey } from './roving.svelte.js';
export {
	CHART_BACKGROUNDS,
	CHART_CLASSES,
	CHART_TONES,
	type ChartTone,
	type ChartToneClasses
} from './colors.js';
export {
	RATING_STEPS,
	nearestIndex,
	scaleBand,
	scaleLinear,
	valueAxis,
	type BandScale,
	type ChartPosition,
	type ValueAxis
} from './scale.js';
