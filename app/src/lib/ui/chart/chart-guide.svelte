<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_CLASSES } from './colors.js';
	import type { ChartPlot } from './chart-frame.svelte';

	/** A thin line down the plot at the active mark's x. */
	let { plot, x }: { plot: ChartPlot; x: number } = $props();
</script>

<line x1={x} x2={x} y1={plot.top} y2={plot.bottom} class={CHART_CLASSES.guide} stroke-width="1" />
