<script lang="ts">
	import { ChartFrame, ChartTooltip } from './index.js';

	/** A made-up 200px tall chart with one marked point and its tooltip. */
	let { x, y }: { x: number; y?: number } = $props();

	const HEIGHT = 200;
	let width = $state(0);
</script>

<ChartFrame
	caption="Made-up points."
	height={HEIGHT}
	pad={{ top: 0, right: 0, bottom: 0, left: 0 }}
	bind:width
	data-testid="chart"
>
	<circle cx={x} cy={y} r="4" />
	{#snippet tooltip()}
		<ChartTooltip {x} {y} height={HEIGHT} {width}>One line</ChartTooltip>
	{/snippet}
</ChartFrame>
