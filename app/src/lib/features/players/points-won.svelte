<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { MatchFormat } from '#lib/domain/index.js';
	import {
		ChartFrame,
		ChartGroup,
		ChartGuide,
		ChartLine,
		ChartLink,
		ChartPoint,
		ChartPointer,
		ChartTooltip,
		ChartValueAxis,
		ChartXLabels,
		RovingFocus,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import {
		POINTS_COLUMNS,
		POINTS_TITLE,
		percent,
		pointsCaption,
		pointsRows,
		pointsSummary,
		pointsText,
		pointsTrend,
		pointsUnlock,
		shareText,
		trendAxis,
		trendName,
		trendNote
	} from './how-you-play.js';
	import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
	import type { InsightsMatch, WonAndLost } from './types.js';

	/**
	 * "Points won" in "How you play" (frontend#788): a dot per match at the player's share of its
	 * points, and a line for the share over 5 matches in a row. The matches are evenly spaced, in the
	 * order sent, because a day can hold several. Each dot links to its match.
	 */
	let {
		part,
		matches,
		format,
		rem
	}: {
		part: WonAndLost;
		/** Oldest first. */
		matches: readonly InsightsMatch[];
		format: MatchFormat;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
	} = $props();

	// Grows with the text, so the tooltip fits in it. At 200% text on a 320px phone its first line
	// wraps for a score such as 105 to 100, and the box is 210px tall.
	const height = $derived(Math.max(192, rem * 7));
	// Keeps the ring around the first and the last dot off the axis labels and inside the chart.
	const INSET = 10;
	let width = $state(0);

	const trend = $derived(pointsTrend(matches));
	const axis = $derived(trendAxis(trend));
	// Room for "100%" at the left and a line of text under the plot, clear of a dot at 0%.
	const pad = $derived({ top: 16, right: 0, bottom: rem * 0.75 + 20, left: rem * 2 + 8 });
	const xOf = $derived(
		scaleLinear(
			[0, trend.points.length - 1],
			[pad.left + INSET, Math.max(pad.left + INSET, width - INSET)]
		)
	);
	const yOf = $derived(scaleLinear([axis.min, axis.max], [height - pad.bottom, pad.top]));
	const dots = $derived(
		trend.points.map((point, index) => ({
			point,
			x: xOf(index),
			y: yOf(percent(point.share)),
			line: yOf(percent(point.recent))
		}))
	);

	// Focus wins over the pointer, as in the rating history chart.
	const roving = new RovingFocus();
	const pointer = new ChartPointer(() => dots.map((dot) => dot.x));
	const active = $derived(roving.focused ?? pointer.hovered);
	const tip = $derived(active === null ? null : (dots[active] ?? null));
	const pointed = $derived(pointer.hovered === null ? null : (dots[pointer.hovered] ?? null));
	const stops = $derived(dots.map((_, index) => index));
	const stop = $derived(roving.stop(stops));

	// Other matches: a dot kept from the last ones never shows.
	$effect.pre(() => {
		void matches;
		untrack(() => {
			roving.reset();
			pointer.hovered = null;
		});
	});

	const href = (code: string) => resolve('/matches/[code]', { code });
</script>

<ChartGroup
	title={POINTS_TITLE}
	state={part.state === 'ready' && part.share !== null ? 'full' : 'empty'}
	summary={pointsSummary(part.share ?? 0, format)}
	caption={pointsCaption(format)}
	columns={POINTS_COLUMNS}
	rows={pointsRows(trend)}
	unlock={pointsUnlock(part, matches.length, format)}
>
	<ChartFrame
		caption="Your share of points in {dots.length} {FORMAT_LABELS[format]} {dots.length === 1
			? 'match'
			: 'matches'}, oldest first."
		{height}
		{pad}
		label="Your {FORMAT_LABELS[format]} matches"
		{pointer}
		bind:width
		data-testid="points-won"
	>
		{#snippet children(plot)}
			<g aria-hidden="true">
				<ChartValueAxis {plot} ticks={axis.ticks} y={yOf} format={(value) => `${value}%`} />
				{#if dots.length > 1}
					<ChartXLabels
						{plot}
						labels={[
							{ x: plot.left, text: 'Oldest', anchor: 'start' },
							{ x: plot.right, text: 'Newest', anchor: 'end' }
						]}
					/>
				{/if}
				{#if tip}<ChartGuide {plot} x={tip.x} />{/if}
			</g>
			{#each dots as dot, index (dot.point.code)}
				<ChartLink
					bind:element={roving.elements[index]}
					href={href(dot.point.code)}
					aria-label={trendName(dot.point)}
					tabindex={index === stop ? 0 : -1}
					class="pointer-events-none outline-none"
					data-testid="points-dot"
					onfocus={() => roving.enter(index)}
					onblur={() => roving.leave()}
					onkeydown={(event) => roving.keydown(event, stops, index)}
				>
					<ChartPoint x={dot.x} y={dot.y} tone="subtle" active={active === index} />
				</ChartLink>
			{/each}
			<!-- Over the dots: the ring in the page color around each one would cut it into dashes. -->
			<g aria-hidden="true" class="pointer-events-none">
				<ChartLine runs={[dots.map((dot) => ({ x: dot.x, y: dot.line }))]} />
			</g>
			{#if pointed}
				<!-- The pointer's link: one real link over the plot to the match the pointer is nearest, as
				     in the rating history chart. A mouse down takes no focus, so focus never sits on a link
				     hidden from screen readers. The click still opens it. -->
				<ChartLink
					href={href(pointed.point.code)}
					tabindex={-1}
					aria-hidden="true"
					data-testid="points-pointer-link"
					onmousedown={(event) => event.preventDefault()}
				>
					<rect x="0" y="0" width={plot.width} height={plot.height} class="fill-transparent" />
				</ChartLink>
			{/if}
		{/snippet}
		{#snippet tooltip()}
			{#if tip}
				<ChartTooltip x={tip.x} {width}>
					<span class="flex flex-wrap gap-x-2 tabular-nums">
						<span class="font-semibold text-secondary">{shareText(tip.point.share)}</span>
						<span class="text-muted">{pointsText(tip.point)}</span>
					</span>
					<span class="text-muted">{formatPlayedOn(tip.point.playedOn)}</span>
					{#if tip.point.over > 1}
						<span class="text-muted tabular-nums">
							Last {tip.point.over}: {shareText(tip.point.recent)}
						</span>
					{/if}
				</ChartTooltip>
			{/if}
		{/snippet}
	</ChartFrame>
	<p class="max-w-md text-sm text-muted" data-testid="points-note">{trendNote(trend)}</p>
</ChartGroup>
