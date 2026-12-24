<script lang="ts">
	import {
		CHART_CLASSES,
		ChartBar,
		ChartFrame,
		ChartGroup,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		SPLIT_CAPTION,
		SPLIT_COLUMNS,
		SPLIT_FAILED,
		SPLIT_TITLE,
		splitLabel,
		splitOf,
		splitRows,
		splitSummary,
		splitUnlock
	} from './how-you-play-more.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	/**
	 * "Doubles and singles" in "How you play" (frontend#789): a bar for the share of points won in
	 * each, on one scale from 0 to 100%. It reads the page's own Stats, whose section has the one
	 * Try again.
	 */
	let {
		view,
		rem
	}: {
		view: PlayerStatsView;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
	} = $props();

	const BAR = 16;
	let width = $state(0);

	const split = $derived(splitOf(view.stats?.formats ?? []));
	const unlock = $derived(splitUnlock(split));
	const summary = $derived(splitSummary(split));
	const xOf = $derived(scaleLinear([0, 100], [0, width]));
	// A line of text over each bar, then a line for the scale and the room `ChartXLabels` keeps.
	const text = $derived(rem * 1.25);
	const row = $derived(text + BAR + 12);
	const height = $derived(row * split.length + rem * 0.75 + 8);
</script>

{#if view.status === 'loading'}
	<ChartGroup title={SPLIT_TITLE} state="sparse">
		<LoadingState label="Loading your stats…" />
	</ChartGroup>
{:else if view.status === 'error'}
	<ChartGroup title={SPLIT_TITLE} state="empty" unlock={{ text: SPLIT_FAILED }} />
{:else}
	<ChartGroup
		title={SPLIT_TITLE}
		state={unlock ? 'empty' : 'full'}
		{summary}
		caption={SPLIT_CAPTION}
		columns={SPLIT_COLUMNS}
		rows={splitRows(split)}
		unlock={unlock ?? undefined}
	>
		<ChartFrame
			caption={summary}
			{height}
			pad={{ top: 0, right: 0, bottom: height - row * split.length, left: 0 }}
			bind:width
			data-testid="format-split"
		>
			{#snippet children(plot)}
				{#each split as side, index (side.format)}
					{const top = $derived(row * index + text)}
					<text x={0} y={top - rem * 0.3} class={[CHART_CLASSES.label, 'text-sm']}>
						{splitLabel(side)}
					</text>
					<!-- The whole scale, behind the bar. -->
					<line
						x1={0}
						x2={width}
						y1={top + BAR / 2}
						y2={top + BAR / 2}
						class={CHART_CLASSES.grid}
					/>
					<ChartBar x={0} y={top} width={xOf(side.points ?? 0)} height={BAR} />
				{/each}
				<ChartXLabels
					{plot}
					labels={[
						{ x: plot.left, text: '0%', anchor: 'start' },
						{ x: plot.right, text: '100%', anchor: 'end' }
					]}
				/>
			{/snippet}
		</ChartFrame>
	</ChartGroup>
{/if}
