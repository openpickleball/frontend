<script lang="ts">
	import {
		ChartBar,
		ChartFrame,
		ChartLink,
		ChartPointer,
		ChartTooltip,
		ChartValueAxis,
		ChartXLabels,
		RovingFocus,
		scaleBand,
		scaleLinear,
		valueAxis,
		type ChartTone
	} from './index.js';

	/** A made-up bar chart built from the shared parts, as a chart on Insights would be. */
	let { bars }: { bars: readonly { label: string; value: number; tone?: ChartTone }[] } = $props();

	const HEIGHT = 160;
	const PAD = { top: 16, right: 16, bottom: 28, left: 44 };
	let width = $state(0);

	const axis = $derived(valueAxis([0, ...bars.map((bar) => bar.value)], [1, 2, 5, 10]));
	const band = $derived(
		scaleBand(bars.length, [PAD.left, Math.max(PAD.left, width - PAD.right)], 8)
	);
	const yOf = $derived(scaleLinear([axis.min, axis.max], [HEIGHT - PAD.bottom, PAD.top]));
	const roving = new RovingFocus();
	const pointer = new ChartPointer(() => bars.map((_, index) => band.middle(index)));
	const active = $derived(roving.focused ?? pointer.hovered);
	const stops = $derived(bars.map((_, index) => index));
	const stop = $derived(roving.stop(stops));
</script>

<ChartFrame
	caption="Made-up matches by month, {bars.length} months."
	height={HEIGHT}
	pad={PAD}
	label="Matches by month"
	{pointer}
	bind:width
	data-testid="bar-chart"
>
	{#snippet children(plot)}
		<g aria-hidden="true">
			<ChartValueAxis {plot} ticks={axis.ticks} y={yOf} format={String} />
			<ChartXLabels
				{plot}
				labels={bars.map((bar, index) => ({ x: band.middle(index), text: bar.label }))}
			/>
		</g>
		{#each bars as bar, index (bar.label)}
			<ChartLink
				bind:element={roving.elements[index]}
				href="#{bar.label}"
				aria-label="{bar.label}: {bar.value}"
				tabindex={index === stop ? 0 : -1}
				class="outline-none"
				data-testid="bar"
				onfocus={() => roving.enter(index)}
				onblur={() => roving.leave()}
				onkeydown={(event) => roving.keydown(event, stops, index)}
			>
				<ChartBar
					x={band.start(index)}
					y={yOf(bar.value)}
					width={band.width}
					height={yOf(0) - yOf(bar.value)}
					tone={bar.tone}
					active={active === index}
				/>
			</ChartLink>
		{/each}
	{/snippet}
	{#snippet tooltip()}
		{#if active !== null}
			<ChartTooltip x={band.middle(active)} {width}>
				{bars[active].label}: {bars[active].value}
			</ChartTooltip>
		{/if}
	{/snippet}
</ChartFrame>
