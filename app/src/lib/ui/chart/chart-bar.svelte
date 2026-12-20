<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_CLASSES, CHART_TONES, type ChartTone } from './colors.js';

	/**
	 * One bar, or one part of a stacked bar: a box in its tone, with an outline in the page color
	 * that keeps it apart from its neighbours, and a ring around it when it is active. A bar with
	 * a value is drawn at least 2px long, so a small value never vanishes; a bar of 0 draws
	 * nothing, and the chart's words say 0.
	 */
	let {
		x,
		y,
		width,
		height,
		tone = 'neutral',
		active = false
	}: {
		x: number;
		y: number;
		width: number;
		height: number;
		tone?: ChartTone;
		active?: boolean;
	} = $props();

	const MIN = 2;
	// Bars grow from their base: up for a column (the base is y + height), right for a row (x).
	const tall = $derived(height > 0 && height < MIN ? MIN : height);
	const top = $derived(y + height - tall);
	const wide = $derived(width > 0 && width < MIN ? MIN : width);
</script>

{#if tall > 0 && wide > 0}
	{#if active}
		<rect
			x={x - 3}
			y={top - 3}
			width={wide + 6}
			height={tall + 6}
			rx="3"
			class={['fill-none', CHART_CLASSES.active]}
			stroke-width="2"
		/>
	{/if}
	<rect
		{x}
		y={top}
		width={wide}
		height={tall}
		rx="2"
		class={[CHART_TONES[tone].fill, CHART_CLASSES.halo]}
		stroke-width="1"
	/>
{/if}
