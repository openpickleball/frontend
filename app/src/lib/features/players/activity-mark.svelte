<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_TONES } from '#lib/ui/chart/index.js';
	import type { ActivityLevel } from './activity.js';

	/**
	 * A day's mark in the activity calendar and its key, in a box of `size` pixels: a dot for no
	 * match, then a square that fills up. The shape alone tells the levels apart, never a color.
	 */
	let { level, x, y, size }: { level: ActivityLevel; x: number; y: number; size: number } =
		$props();

	const STROKE = 1.5;
</script>

{#if level === 'none'}
	<circle
		cx={x + size / 2}
		cy={y + size / 2}
		r={Math.max(1.25, size / 8)}
		class={CHART_TONES.subtle.fill}
	/>
{:else if level === 'many'}
	<rect {x} {y} width={size} height={size} rx="1" class={CHART_TONES.neutral.fill} />
{:else}
	{#if level === 'few'}
		<rect {x} y={y + size / 2} width={size} height={size / 2} class={CHART_TONES.neutral.fill} />
	{/if}
	<!-- The line is drawn inside the box, so an outlined square is as big as a filled one. -->
	<rect
		x={x + STROKE / 2}
		y={y + STROKE / 2}
		width={size - STROKE}
		height={size - STROKE}
		rx="0.5"
		stroke-width={STROKE}
		class={['fill-none', CHART_TONES.neutral.stroke]}
	/>
{/if}
