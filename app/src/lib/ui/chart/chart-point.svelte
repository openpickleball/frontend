<svelte:options namespace="svg" />

<script lang="ts" module>
	/** A mark's shape. A dash is always filled. */
	export type ChartShape = 'dot' | 'square' | 'dash';
</script>

<script lang="ts">
	import { CHART_CLASSES, CHART_TONES, type ChartTone } from './colors.js';

	/**
	 * One point: an 8px dot in its tone with a 2px ring in the page color, a ring around it when it
	 * is active, and a 24px target around it for a finger. `hollow` has the page color inside and
	 * the tone as its outline, for a mark that says less, such as a small group. `shape` makes it a
	 * square or a short dash, for marks that differ by more than their tone.
	 */
	let {
		x,
		y,
		tone = 'neutral',
		shape = 'dot',
		active = false,
		hollow = false,
		small = false
	}: {
		x: number;
		y: number;
		tone?: ChartTone;
		shape?: ChartShape;
		active?: boolean;
		hollow?: boolean;
		/** Three quarters of the size, for a chart crowded with marks. The target stays as large. */
		small?: boolean;
	} = $props();

	const scale = $derived(small ? 0.75 : 1);
</script>

<circle cx={x} cy={y} r="12" class="fill-transparent" />
{#if active}
	<circle cx={x} cy={y} r="9" class={['fill-none', CHART_CLASSES.active]} stroke-width="2" />
{/if}
{#if shape === 'dash'}
	<rect
		x={x - 5 * scale}
		y={y - 1.5 * scale}
		width={10 * scale}
		height={3 * scale}
		class={[CHART_TONES[tone].fill, CHART_CLASSES.halo]}
		stroke-width={2 * scale}
		paint-order="stroke"
	/>
{:else if shape === 'square'}
	<rect
		x={x - 3.5 * scale}
		y={y - 3.5 * scale}
		width={7 * scale}
		height={7 * scale}
		class={hollow
			? [CHART_CLASSES.hollow, CHART_TONES[tone].stroke]
			: [CHART_TONES[tone].fill, CHART_CLASSES.halo]}
		stroke-width="1.5"
	/>
{:else if hollow}
	<!-- As large as a filled dot looks inside its halo, so it never weighs more. -->
	<circle
		cx={x}
		cy={y}
		r={3.5 * scale}
		class={[CHART_CLASSES.hollow, CHART_TONES[tone].stroke]}
		stroke-width="1.5"
	/>
{:else}
	<circle
		cx={x}
		cy={y}
		r={4 * scale}
		class={[CHART_TONES[tone].fill, CHART_CLASSES.halo]}
		stroke-width={2 * scale}
	/>
{/if}
