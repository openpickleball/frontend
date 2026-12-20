<svelte:options namespace="svg" />

<script lang="ts">
	import { CHART_TONES } from './colors.js';

	/**
	 * A line through each run of points. A run of one draws nothing: its point stands alone. A gap
	 * between runs is a break in the line, such as a rating a recount removed.
	 */
	let { runs }: { runs: readonly (readonly { x: number; y: number }[])[] } = $props();

	const paths = $derived(
		runs
			.filter((run) => run.length > 1)
			.map((run) => run.map((point, i) => `${i === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' '))
	);
</script>

{#each paths as d, index (index)}
	<path
		{d}
		class={['fill-none', CHART_TONES.neutral.stroke]}
		stroke-width="2"
		stroke-linejoin="round"
		stroke-linecap="round"
	/>
{/each}
