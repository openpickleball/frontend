<svelte:options namespace="svg" />

<script lang="ts" module>
	export type ChartXLabel = {
		x: number;
		text: string;
		/** Which end of the text sits at `x`. */
		anchor?: 'start' | 'middle' | 'end';
	};
</script>

<script lang="ts">
	import { CHART_CLASSES } from './colors.js';
	import type { ChartPlot } from './chart-frame.svelte';

	/**
	 * Labels along the bottom of the plot, such as the first and last dates, or one under each
	 * bar. Decoration only: the caption, a tooltip or a table says the same.
	 */
	let { plot, labels }: { plot: ChartPlot; labels: readonly ChartXLabel[] } = $props();
</script>

{#each labels as label, index (index)}
	<text
		x={label.x}
		y={plot.height - 8}
		text-anchor={label.anchor ?? 'middle'}
		class={[CHART_CLASSES.label, 'text-xs']}
	>
		{label.text}
	</text>
{/each}
