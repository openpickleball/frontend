<script lang="ts">
	import {
		CHART_CLASSES,
		CHART_TONES,
		ChartBar,
		ChartFrame,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { groupsAxis, ratingText } from './rating-groups.js';
	import type { RatingGroups } from './types.js';

	/**
	 * Ratings by group (frontend#801): across, the rating. Each group has its name, then a bar over
	 * the middle half of its players with a mark at the median. The name is above the bar at every
	 * width, so it fits a phone with large text. The axis need not start at 0, because a bar shows
	 * where the ratings are. The drawing is hidden from screen readers: the words above it and the
	 * table under it say the same, so nothing here takes focus or the pointer.
	 */
	let {
		chart,
		caption
	}: {
		/** A chart with groups. */
		chart: RatingGroups;
		/** What the chart shows. */
		caption: string;
	} = $props();

	let width = $state(0);
	// One rem in pixels, read from the page: the words grow with the text size (frontend#829), so
	// the room for them does too.
	let rem = $state(16);

	const BAR = 12;
	const MARK = 4;
	// The mark is as high as this, and stands out of the bar at both sides.
	const LANE = 20;
	const ROW_GAP = 12;

	const axis = $derived(groupsAxis(chart));
	const line = $derived(rem * 1.25);
	const rowHeight = $derived(line + 4 + LANE + ROW_GAP);
	// Half of the first and of the last rating's label, which are centered on the ends of the axis.
	const side = $derived(rem * 0.75 + 2);
	const pad = $derived({ top: 0, right: side, bottom: rem + 8, left: side });
	const height = $derived(rowHeight * chart.groups.length + pad.bottom);
</script>

<div class="relative grid min-w-0 gap-2">
	<!-- One rem wide, to read the text size from. -->
	<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
	<ChartFrame
		caption={`Chart: ${caption}. The table under See the numbers has every value.`}
		{height}
		{pad}
		bind:width
		data-testid="rating-groups"
	>
		{#snippet children(plot)}
			{const x = $derived(scaleLinear([axis.min, axis.max], [plot.left, plot.right]))}
			{#each chart.groups as group, index (group.name)}
				{const top = $derived(rowHeight * index)}
				{const lane = $derived(top + line + 4)}
				<g data-testid="group-row">
					<text
						x={0}
						y={top + line / 2}
						dominant-baseline="central"
						class={[CHART_TONES.neutral.fill, 'text-sm']}
					>
						{group.name}
					</text>
					<!-- The grid is only beside the bars, so no line runs through a name. -->
					{#each axis.ticks as tick (tick)}
						<line
							x1={x(tick)}
							x2={x(tick)}
							y1={lane}
							y2={lane + LANE}
							class={CHART_CLASSES.grid}
							stroke-width="1"
						/>
					{/each}
					<g data-part="middle">
						<ChartBar
							x={x(group.low)}
							y={lane + (LANE - BAR) / 2}
							width={x(group.high) - x(group.low)}
							height={BAR}
							tone="subtle"
						/>
					</g>
					<g data-part="median">
						<ChartBar x={x(group.median) - MARK / 2} y={lane} width={MARK} height={LANE} />
					</g>
				</g>
			{/each}
			<ChartXLabels
				{plot}
				labels={axis.ticks.map((tick) => ({ x: x(tick), text: ratingText(tick) }))}
			/>
		{/snippet}
	</ChartFrame>
	<p class="text-right text-xs text-faint" aria-hidden="true">Across: {chart.format} rating</p>
</div>
