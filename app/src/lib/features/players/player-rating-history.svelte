<script lang="ts">
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import type { Snippet } from 'svelte';
	import { parsePlayerCode } from '#lib/domain/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import RatingHistoryChart from './rating-history-chart.svelte';
	import type { ChartRange } from './chart-range.js';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import type { RatingFormat } from './types.js';

	/**
	 * The "Rating history" section of a player's Insights page: the chart, with its time range
	 * select, a summary sentence above it and the table behind "See the numbers" under it. The table
	 * is a disclosure under the chart, not a Chart or Table switch (frontend#787); the Every change
	 * page lists each change. The profile
	 * loads the series and waits for it, so this shows what came back. A 404 (an unknown code or
	 * an inactive account, which the backend answers alike) leaves the section out and never says
	 * why. It charts only Singles and Doubles. Its reliability is the level the backend sent with
	 * each change, in the strip, the point names and the table (frontend#791), never a number.
	 */
	let {
		series,
		player,
		mine,
		format,
		range,
		onrange,
		aside
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/** The profile player's code, as the backend sent it. */
		player: string;
		/** The signed-in player's own code, or null while it is not known. */
		mine: string | null;
		/** The format the profile's picker shows, Singles or Doubles (frontend#408). */
		format?: RatingFormat;
		/** The chart's time range, kept in the page's address (frontend#566). */
		range?: ChartRange;
		/** Called with each range the player picks. The range select only shows with it. */
		onrange?: (range: ChartRange) => void;
		/** A link next to the title, such as the link to every change. */
		aside?: Snippet;
	} = $props();

	// The backend shows a match page only to its players, so only your own points link to it.
	const own = $derived.by(() => {
		const parsed = parsePlayerCode(player);
		return mine !== null && parsed.ok && parsed.value === mine;
	});
</script>

{#snippet tag()}
	{#if series.status === 'ready' && series.items.some((change) => change.demonstration)}
		<DemonstrationBadge yours={own} />
	{/if}
{/snippet}

{#if series.status !== 'hidden' && series.status !== 'idle'}
	<Section
		title="Rating history"
		{aside}
		{tag}
		tabindex={-1}
		class="outline-none"
		data-testid="player-rating-history"
	>
		<RatingHistoryChart {series} linkMatches={own} {format} {range} {onrange} />
	</Section>
{/if}
