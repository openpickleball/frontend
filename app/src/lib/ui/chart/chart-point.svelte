<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_CLASSES, CHART_TONES, type ChartTone } from './colors.js';

	/**
	 * One point: an 8px dot in its tone with a 2px ring in the page color, a ring around it when it
	 * is active, and a 24px target around it for a finger.
	 */
	let {
		x,
		y,
		tone = 'neutral',
		active = false
	}: { x: number; y: number; tone?: ChartTone; active?: boolean } = $props();
</script>

<circle cx={x} cy={y} r="12" class="fill-transparent" />
{#if active}
	<circle cx={x} cy={y} r="9" class={['fill-none', CHART_CLASSES.active]} stroke-width="2" />
{/if}
<circle cx={x} cy={y} r="4" class={[CHART_TONES[tone].fill, CHART_CLASSES.halo]} stroke-width="2" />
