<script lang="ts">
	import {
		CHART_TONES,
		ChartBar,
		ChartFrame,
		ChartValueAxis,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { countAxis, ratingTicks } from './rating-spread.js';
	import type { RatingSpread } from './types.js';

	/**
	 * How ratings are spread (frontend#792): across, the rating; up, the rounded count as sent, from
	 * 0. Each bar runs from its band's lower end to its upper one, so a band that was joined with its
	 * neighbor is a wider bar. "You are here" stands at the player's own rating, as the API gave it.
	 * The drawing is hidden from screen readers: the words above it and the table under it say the
	 * same, so nothing here takes focus or the pointer.
	 */
	let {
		spread,
		value = null
	}: {
		/** A spread with bands. */
		spread: RatingSpread;
		/** The player's own settled rating, inside the bands. Null draws no marker. */
		value?: number | null;
	} = $props();

	let width = $state(0);
	// One rem in pixels, read from the page: the labels grow with the text size (frontend#829), so
	// the room for them does too.
	let rem = $state(16);

	const YOU = 'You are here';
	const MARKER = 4;
	// Half the space between two bars.
	const GAP = 1;
	const AXIS = 'text-xs text-faint';

	const axis = $derived(countAxis(spread));
	const countText = (count: number) => count.toLocaleString('en-US');
	const pad = $derived({
		// The highest count's label rises half a line above the plot. "You are here" stays above it.
		top: value === null ? rem * 0.5 + 4 : rem * 2.25,
		// Half of the last rating's label, which is centered on the end of the last bar.
		right: rem * 0.75 + 2,
		bottom: rem * 1.25 + 16,
		// The longest count: a digit in the axis text is less than half a rem wide.
		left: rem * 0.5 * countText(axis.max).length + 8
	});
	const plotWidth = $derived(Math.max(0, width - pad.left - pad.right));
	const height = $derived(pad.top + Math.min(240, Math.max(160, plotWidth / 2)) + pad.bottom);
	// "2.0" and the space after it.
	const ticks = $derived(ratingTicks(spread, Math.floor(plotWidth / (rem * 1.75)) + 1));
	// Half of "You are here". Nearer to an edge than this, it lines up with the marker instead.
	const edge = $derived(rem * 3.25);
</script>

<div class="relative grid min-w-0 gap-2">
	<!-- One rem wide, to read the text size from. -->
	<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
	<p class={AXIS} aria-hidden="true">Up: players, rounded down</p>
	<ChartFrame
		caption={`Chart: OPEN players by ${spread.format} rating. The table under See the numbers has every value.`}
		{height}
		{pad}
		bind:width
		data-testid="rating-spread"
	>
		{#snippet children(plot)}
			{const x = $derived(
				scaleLinear(
					[spread.bands[0].from, spread.bands[spread.bands.length - 1].to],
					[plot.left, plot.right]
				)
			)}
			{const y = $derived(scaleLinear([axis.min, axis.max], [plot.bottom, plot.top]))}
			<ChartValueAxis {plot} ticks={axis.ticks} {y} format={countText} />
			<ChartXLabels
				{plot}
				labels={ticks.map((rating) => ({ x: x(rating), text: rating.toFixed(1) }))}
			/>
			{#each spread.bands as band (band.from)}
				{#if band.atLeast !== null}
					<g data-testid="spread-band">
						<ChartBar
							x={x(band.from) + GAP}
							y={y(band.atLeast)}
							width={Math.max(0, x(band.to) - x(band.from) - GAP * 2)}
							height={plot.bottom - y(band.atLeast)}
							tone="subtle"
						/>
					</g>
				{/if}
			{/each}
			{#if value !== null}
				{const at = $derived(x(value))}
				{const anchor = $derived(at < edge ? 'start' : width - at < edge ? 'end' : 'middle')}
				<g data-testid="spread-marker">
					<ChartBar
						x={at - MARKER / 2}
						y={plot.top}
						width={MARKER}
						height={plot.bottom - plot.top}
					/>
				</g>
				<text
					x={anchor === 'start' ? at - MARKER / 2 : anchor === 'end' ? at + MARKER / 2 : at}
					y={plot.top - rem}
					text-anchor={anchor}
					class={[CHART_TONES.neutral.fill, 'text-sm font-semibold']}
				>
					{YOU}
				</text>
			{/if}
		{/snippet}
	</ChartFrame>
	<p class={[AXIS, 'text-right']} aria-hidden="true">Across: {spread.format} rating</p>
</div>
