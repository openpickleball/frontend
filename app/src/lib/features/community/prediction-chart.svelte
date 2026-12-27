<script lang="ts">
	import {
		CHART_TONES,
		ChartFrame,
		ChartPoint,
		ChartValueAxis,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { percentText, predictionChartCaption } from './predictions.js';
	import type { PredictionGroup } from './types.js';

	/** A group to draw. The matches recorded in OPEN come with no range and no small dot. */
	type PlottedGroup = Pick<PredictionGroup, 'chanceFrom' | 'predictedChance' | 'winRate'> &
		Partial<Pick<PredictionGroup, 'winRateLow' | 'winRateHigh' | 'small'>>;

	/**
	 * Predicted against actual (frontend#794): across, the mean chance the engine gave; up, how often
	 * that team won, both 0 to 100%. Each group is a dot with a line for its 95% range, when one is
	 * sent, and hollow when the group is small. The dashed diagonal is where the two are equal. The
	 * drawing is hidden from screen readers: the table under it has every value, so the dots take no
	 * focus and no pointer.
	 */
	let { groups }: { groups: readonly PlottedGroup[] } = $props();

	let width = $state(0);
	// One rem in pixels, read from the page: the labels grow with the text size (frontend#829), so
	// the room for them does too.
	let rem = $state(16);

	const pad = $derived({
		top: rem * 0.5 + 4,
		right: 8,
		bottom: rem + 16,
		left: rem * 2.25 + 8
	});
	// As tall as it is wide on a phone, so the diagonal runs at 45 degrees, and no taller than this
	// on a wide screen.
	const MAX_PLOT = 320;
	const height = $derived(
		pad.top + Math.min(MAX_PLOT, Math.max(0, width - pad.left - pad.right)) + pad.bottom
	);
	const AXIS = 'text-xs text-faint';
</script>

<div class="relative grid min-w-0 gap-2">
	<!-- One rem wide, to read the text size from. -->
	<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
	<p class={AXIS} aria-hidden="true">Up: how often teams won</p>
	<ChartFrame
		caption={predictionChartCaption(groups)}
		{height}
		{pad}
		bind:width
		data-testid="prediction-chart"
	>
		{#snippet children(plot)}
			{const x = $derived(scaleLinear([0, 1], [plot.left, plot.right]))}
			{const y = $derived(scaleLinear([0, 1], [plot.bottom, plot.top]))}
			<ChartValueAxis {plot} ticks={[0, 0.25, 0.5, 0.75, 1]} {y} format={percentText} />
			<ChartXLabels
				{plot}
				labels={[
					{ x: x(0), text: percentText(0), anchor: 'start' },
					{ x: x(0.5), text: percentText(0.5) },
					{ x: x(1), text: percentText(1), anchor: 'end' }
				]}
			/>
			<line
				x1={x(0)}
				y1={y(0)}
				x2={x(1)}
				y2={y(1)}
				class={CHART_TONES.subtle.stroke}
				stroke-width="1"
				stroke-dasharray="4 4"
				data-testid="prediction-diagonal"
			/>
			{#each groups as group (group.chanceFrom)}
				<g data-testid="prediction-group">
					{#if group.winRateLow !== undefined && group.winRateHigh !== undefined}
						<line
							x1={x(group.predictedChance)}
							x2={x(group.predictedChance)}
							y1={y(group.winRateLow)}
							y2={y(group.winRateHigh)}
							class={CHART_TONES.subtle.stroke}
							stroke-width="2"
						/>
					{/if}
					<ChartPoint x={x(group.predictedChance)} y={y(group.winRate)} hollow={group.small} />
				</g>
			{/each}
		{/snippet}
	</ChartFrame>
	<p class={[AXIS, 'text-right']} aria-hidden="true">Across: average chance the engine gave</p>
</div>
