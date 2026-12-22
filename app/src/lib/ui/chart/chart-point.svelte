<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_CLASSES, CHART_TONES, type ChartTone } from './colors.js';

	/**
	 * One point: an 8px dot in its tone with a 2px ring in the page color, a ring around it when it
	 * is active, and a 24px target around it for a finger. `hollow` has the page color inside and
	 * the tone as its outline, for a mark that says less, such as a small group.
	 */
	let {
		x,
		y,
		tone = 'neutral',
		active = false,
		hollow = false
	}: {
		x: number;
		y: number;
		tone?: ChartTone;
		active?: boolean;
		hollow?: boolean;
	} = $props();
</script>

<circle cx={x} cy={y} r="12" class="fill-transparent" />
{#if active}
	<circle cx={x} cy={y} r="9" class={['fill-none', CHART_CLASSES.active]} stroke-width="2" />
{/if}
{#if hollow}
	<!-- As large as a filled dot looks inside its halo, so it never weighs more. -->
	<circle
		cx={x}
		cy={y}
		r="3.5"
		class={[CHART_CLASSES.hollow, CHART_TONES[tone].stroke]}
		stroke-width="1.5"
	/>
{:else}
	<circle
		cx={x}
		cy={y}
		r="4"
		class={[CHART_TONES[tone].fill, CHART_CLASSES.halo]}
		stroke-width="2"
	/>
{/if}
