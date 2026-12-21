/**
 * Shared parts for our own SVG charts (frontend#786): no chart library. See "Chart library" in
 * the backend's Insights plan (docs/insights/03-proposal.md) and plans/rating-history-chart/.
 *
 * A chart is a `ChartFrame` holding a `ChartValueAxis`, `ChartXLabels`, a `ChartGuide` and its
 * marks (`ChartLine` and `ChartPoint`, or `ChartBar`), each in a `ChartLink` when it opens a
 * page, an optional `ChartStrip` under the plot, then a `ChartTooltip` and a `ChartKey`.
 * `ChartPointer` follows the pointer and `RovingFocus` the keyboard. Colors come only from
 * `CHART_TONES` and `CHART_CLASSES`, which use the existing tokens.
 */
export { default as ChartFrame, type ChartPad, type ChartPlot } from './chart-frame.svelte';
export { default as ChartValueAxis } from './chart-value-axis.svelte';
export { default as ChartXLabels, type ChartXLabel } from './chart-x-labels.svelte';
export { default as ChartGuide } from './chart-guide.svelte';
export { default as ChartLine } from './chart-line.svelte';
export { default as ChartPoint } from './chart-point.svelte';
export { default as ChartBar } from './chart-bar.svelte';
export { default as ChartLink } from './chart-link.svelte';
export { default as ChartTooltip } from './chart-tooltip.svelte';
export { default as ChartKey, type ChartKeyEntry } from './chart-key.svelte';
export { default as ChartStrip, STRIP_HEIGHT, type ChartStripRun } from './chart-strip.svelte';
export { placeWords, stripRuns, type StripMark, type StripRun, type StripWord } from './strip.js';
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
	type ValueAxis
} from './scale.js';
