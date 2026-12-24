<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		CHART_TONES,
		ChartBar,
		ChartFrame,
		ChartSection,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import {
		STANDING_COLUMNS,
		STANDING_TITLE,
		rankingsQuery,
		standingCaption,
		standingRows,
		standingSummary
	} from './player-standing.js';
	import type { Rating, RatingFormat } from './types.js';

	/**
	 * "Where you stand" on your own Insights page (frontend#366): a bar from 0 to 100 with a marker
	 * at the percentile the rating lookup sent, its summary and its table. Nothing at all when the
	 * picked format has no rating or the backend sent no percentile, since the app cannot tell why.
	 */
	let { rating, format }: { rating: Rating | null | undefined; format: RatingFormat } = $props();

	const percentile = $derived(rating?.percentile ?? null);

	// The plot, in pixels. The value's label sits over the marker, the ends' labels under the bar.
	// The labels are in rem, so the pads leave room for them at 200% text (frontend#829): there the
	// 0 and 100 stay clear of a marker at either end, and the value's label sits far enough above
	// the marker that its descenders do not reach it.
	const HEIGHT = 96;
	const PAD = { top: 40, right: 8, bottom: 36, left: 8 };
	const LABEL_GAP = 12;
	const TRACK = 8;
	const MARKER = { width: 4, height: 20 };
	// Near an end, the value's label lines up with the marker instead of centring on it, so it
	// stays inside the chart.
	const EDGE = 32;

	let width = $state(0);
</script>

{#if rating && percentile !== null}
	{const summary = $derived(standingSummary(format, percentile))}
	<ChartSection
		title={STANDING_TITLE}
		state="full"
		{summary}
		caption={standingCaption(format)}
		columns={STANDING_COLUMNS}
		rows={standingRows(format, percentile)}
	>
		{#snippet tag()}
			{#if rating.demonstration}<DemonstrationBadge yours />{/if}
		{/snippet}
		{#snippet aside()}
			<SectionLink href={`${resolve(ROUTES.players)}${rankingsQuery(format)}`}>
				Rankings
			</SectionLink>
		{/snippet}
		<ChartFrame
			caption={summary}
			height={HEIGHT}
			pad={PAD}
			bind:width
			data-testid="player-standing"
		>
			{#snippet children(plot)}
				{const x = $derived(scaleLinear([0, 100], [plot.left, plot.right])(percentile))}
				{const middle = $derived((plot.top + plot.bottom) / 2)}
				{const anchor = $derived(
					x - plot.left < EDGE ? 'start' : plot.right - x < EDGE ? 'end' : 'middle'
				)}
				<g data-testid="standing-track">
					<ChartBar
						x={plot.left}
						y={middle - TRACK / 2}
						width={plot.right - plot.left}
						height={TRACK}
						tone="subtle"
					/>
				</g>
				<g data-testid="standing-marker">
					<ChartBar
						x={x - MARKER.width / 2}
						y={middle - MARKER.height / 2}
						width={MARKER.width}
						height={MARKER.height}
					/>
				</g>
				<text
					x={anchor === 'start'
						? x - MARKER.width / 2
						: anchor === 'end'
							? x + MARKER.width / 2
							: x}
					y={plot.top - LABEL_GAP}
					text-anchor={anchor}
					class={[CHART_TONES.neutral.fill, 'text-sm font-semibold tabular-nums']}
				>
					{percentile}%
				</text>
				<ChartXLabels
					{plot}
					labels={[
						{ x: plot.left, text: '0', anchor: 'start' },
						{ x: plot.right, text: '100', anchor: 'end' }
					]}
				/>
			{/snippet}
		</ChartFrame>
	</ChartSection>
{/if}
