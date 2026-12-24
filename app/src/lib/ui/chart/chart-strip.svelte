<svelte:options namespace="svg" />

<script lang="ts" module>
	/** The strip's height in the SVG: its label, the bars and the words under them. */
	export const STRIP_HEIGHT = 56;

	/** One run of the strip, ready to draw. */
	export type ChartStripRun = {
		readonly from: number;
		readonly to: number;
		/** How full the bar is, from 1 to `steps`. */
		readonly step: number;
		readonly word: string;
		/** The run holds the active mark: its word is bold. */
		readonly active?: boolean;
	};
</script>

<script lang="ts">
	import { CHART_CLASSES, CHART_TONES } from './colors.js';
	import { placeWords } from './strip.js';

	/**
	 * A strip under a chart (frontend#791): a label, then one bar per run of the same key, whose
	 * height steps up with `step`, and the run's word under its start. All in one tone, so height
	 * and words carry the meaning, never color. Decoration only: the caption, the marks' names and
	 * the tooltip say the same.
	 */
	let {
		top,
		left,
		right,
		label,
		runs,
		steps = 3
	}: {
		/** The strip's top edge in the SVG. */
		top: number;
		/** The plot's left edge, where the label starts. */
		left: number;
		/** The plot's right edge, where the last word may end. */
		right: number;
		label: string;
		runs: readonly ChartStripRun[];
		steps?: number;
	} = $props();

	const BAR = 12;
	const barTop = $derived(top + 20);
	const words = $derived(
		placeWords(
			runs,
			runs.map((run) => run.word),
			right
		)
	);
</script>

<g data-testid="chart-strip">
	<text x={left} y={top + 12} class={[CHART_CLASSES.label, 'text-xs']}>{label}</text>
	{#each runs as run, index (index)}
		{const height = $derived((BAR * Math.min(Math.max(run.step, 1), steps)) / steps)}
		{const start = $derived(run.from + (index === 0 ? 0 : 1))}
		{const end = $derived(run.to - (index === runs.length - 1 ? 0 : 1))}
		<rect
			x={start}
			y={barTop + BAR - height}
			width={Math.max(0, end - start)}
			{height}
			rx="2"
			class={CHART_TONES.subtle.fill}
			data-testid="chart-strip-run"
			data-step={run.step}
		/>
	{/each}
	{#each runs as run, index (index)}
		{const word = $derived(words[index])}
		{#if word}
			<text
				x={word.x}
				y={barTop + BAR + 16}
				text-anchor={word.anchor}
				class={['fill-muted text-xs', run.active && 'font-semibold']}
				data-testid="chart-strip-word"
			>
				{run.word}
			</text>
		{/if}
	{/each}
</g>
