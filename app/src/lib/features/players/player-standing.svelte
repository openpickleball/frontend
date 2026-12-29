<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		CHART_TONES,
		ChartBar,
		ChartFrame,
		ChartGroup,
		ChartXLabels,
		scaleLinear
	} from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { hasStanding } from './group-standing.js';
	import GroupStandings from './group-standing.svelte';
	import type { GroupStandingView } from './group-standing-view.svelte.js';
	import {
		RANKED_TITLE,
		STANDING_COLUMNS,
		STANDING_TITLE,
		rankingsQuery,
		standingCaption,
		standingRows,
		standingSummary
	} from './player-standing.js';
	import type { Rating, RatingFormat } from './types.js';

	/**
	 * "Where you stand" on your own Insights page: a bar from 0 to 100 with a marker at the percentile
	 * the rating lookup sent, its summary and its table (frontend#366), then where you are in your age
	 * group and division, or why there is no answer (frontend#1001). The bar shows only with a
	 * percentile, and the groups only from a backend that has them (not after a 404). With neither
	 * there is no section.
	 */
	let {
		rating,
		format,
		groups
	}: {
		rating: Rating | null | undefined;
		format: RatingFormat;
		/** Your age group and division. The parent owns it and loads it. */
		groups: GroupStandingView;
	} = $props();

	const percentile = $derived(rating?.percentile ?? null);
	const hasGroups = $derived(groups.status !== 'idle' && groups.status !== 'hidden');
	const labeled = $derived(
		(percentile !== null && rating?.demonstration) ||
			(groups.answer?.demonstration && hasStanding(groups.answer))
	);

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while it loads again, so put focus on the section once it settles. A 404
	// with no bar then leaves the section out, so focus goes to the page title. A dropped retry (the
	// page moved on) moves no focus.
	async function retry() {
		if (!(await groups.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}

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

{#snippet tag()}
	{#if labeled}<DemonstrationBadge yours />{/if}
{/snippet}

{#snippet rankings()}
	<SectionLink href={`${resolve(ROUTES.players)}${rankingsQuery(format)}`}>Rankings</SectionLink>
{/snippet}

{#snippet bar(percentile: number)}
	{const summary = $derived(standingSummary(format, percentile))}
	<ChartGroup
		title={hasGroups ? RANKED_TITLE : undefined}
		state="full"
		{summary}
		caption={standingCaption(format)}
		columns={STANDING_COLUMNS}
		rows={standingRows(format, percentile)}
	>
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
	</ChartGroup>
{/snippet}

{#if percentile !== null || hasGroups}
	<Section
		bind:ref={root}
		title={STANDING_TITLE}
		{tag}
		aside={percentile !== null ? rankings : undefined}
		tabindex={-1}
		class="outline-none"
	>
		<div class="grid min-w-0 grid-cols-1 gap-8">
			{#if percentile !== null}{@render bar(percentile)}{/if}
			{#if hasGroups}
				<GroupStandings view={groups} hasBar={percentile !== null} onretry={retry} />
			{/if}
		</div>
	</Section>
{/if}
