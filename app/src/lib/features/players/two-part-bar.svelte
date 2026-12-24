<script lang="ts">
	import { ChartBar, ChartFrame, ChartXLabels } from '#lib/ui/chart/index.js';

	/**
	 * One bar in two parts, for a group in "How you play" (frontend#788, #918): what you won from the
	 * left, and the rest to the right, with a label under each end. Place and words tell them apart,
	 * never color.
	 */
	let {
		won,
		rest,
		labels,
		caption,
		rem,
		testid
	}: {
		won: number;
		/** What the right part counts. The two are never both 0. */
		rest: number;
		/** The words under the left end and the right end. */
		labels: readonly [string, string];
		/** What a screen reader hears for the bar. */
		caption: string;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
		testid: string;
	} = $props();

	const BAR = 16;
	// The page shows between the two parts.
	const GAP = 2;
	let width = $state(0);

	const gap = $derived(won > 0 && rest > 0 ? GAP : 0);
	const left = $derived(((width - gap) * won) / (won + rest));
	// The bar, a gap, a line of text, and the room `ChartXLabels` keeps under it.
	const height = $derived(BAR + 8 + rem * 0.75 + 8);
</script>

<ChartFrame
	{caption}
	{height}
	pad={{ top: 0, right: 0, bottom: height - BAR, left: 0 }}
	bind:width
	data-testid={testid}
>
	{#snippet children(plot)}
		<ChartBar x={0} y={0} width={left} height={BAR} />
		<ChartBar x={left + gap} y={0} width={width - gap - left} height={BAR} tone="subtle" />
		<ChartXLabels
			{plot}
			labels={[
				{ x: plot.left, text: labels[0], anchor: 'start' },
				{ x: plot.right, text: labels[1], anchor: 'end' }
			]}
		/>
	{/snippet}
</ChartFrame>
