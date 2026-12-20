<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_CLASSES } from './colors.js';
	import type { ChartPlot } from './chart-frame.svelte';

	/**
	 * The value axis: a grid line across the plot at each tick, with its label to the left.
	 * Decoration only, hidden from screen readers by the group it is drawn in.
	 */
	let {
		plot,
		ticks,
		y,
		format
	}: {
		plot: ChartPlot;
		ticks: readonly number[];
		/** Where a value sits in the plot. */
		y: (value: number) => number;
		/** A tick's label. */
		format: (value: number) => string;
	} = $props();
</script>

{#each ticks as value (value)}
	<line
		x1={plot.left}
		x2={plot.right}
		y1={y(value)}
		y2={y(value)}
		class={CHART_CLASSES.grid}
		stroke-width="1"
	/>
	<text
		x={plot.left - 8}
		y={y(value)}
		text-anchor="end"
		dominant-baseline="middle"
		class={[CHART_CLASSES.label, 'text-xs tabular-nums']}
	>
		{format(value)}
	</text>
{/each}
