<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { StatsAlert } from '#lib/features/players/index.js';
	import { ChartGroup, ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import CountBars from './count-bars.svelte';
	import {
		MATCH_CHARTS,
		MATCH_CHARTS_EMPTY,
		MATCH_CHARTS_NOTE,
		MATCH_CHARTS_TITLE,
		MATCH_CHART_MISSING,
		chartNote,
		chartRows,
		chartSummary,
		chartTable,
		chartUnlock,
		matchChartsState
	} from './match-charts.js';
	import { fetchCommunityCharts } from './services.js';
	import { StatRead } from './stat-read.svelte.js';
	import type { MatchChart } from './types.js';

	/**
	 * "Matches in OPEN" on the Community page (frontend#793): matches by month, by day of the week
	 * and by format, from one read. The counts are of matches, not ratings, so there is a
	 * Demonstration label only if the API says that a chart shown here is one.
	 */
	let {
		fetch = fetchCommunityCharts
	}: {
		/** A seam for tests. */
		fetch?: () => Promise<MatchChart[]>;
	} = $props();

	const view = new StatRead(untrack(() => fetch));
	onMount(() => {
		void view.load();
		return () => view.cancel();
	});

	const charts = $derived(view.value ?? []);

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the charts load again, so put focus on the section once they settle,
	// not let it fall to the page body. A dropped retry (the player left the page) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		root?.focus();
	}
</script>

{#snippet tag()}
	{#if charts.some((chart) => chart.demonstration && !chart.sparse)}<DemonstrationBadge />{/if}
{/snippet}

<Section bind:ref={root} title={MATCH_CHARTS_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if view.status === 'loading'}
		<LoadingState label="Loading the match charts…" />
	{:else if view.status === 'error'}
		<StatsAlert
			kind={view.errorKind}
			failed="The match charts didn't load."
			offline="The match charts need a connection."
			onretry={retry}
		/>
	{:else if charts.length === 0}
		<ChartUnlock text={MATCH_CHARTS_EMPTY} />
	{:else}
		<div class="grid min-w-0 gap-8">
			{#each MATCH_CHARTS as { name, title, caption } (name)}
				{const chart = $derived(charts.find((sent) => sent.name === name))}
				{#if chart}
					<ChartGroup
						{title}
						state={matchChartsState(chart)}
						summary={chartSummary(chart)}
						{caption}
						{...chartTable(chart)}
						unlock={chartUnlock(chart)}
						note={chartNote(chart)}
					>
						{#if !chart.sparse}<CountBars {caption} rows={chartRows(chart)} />{/if}
					</ChartGroup>
				{:else}
					<ChartGroup {title} state="empty" unlock={{ text: MATCH_CHART_MISSING }} />
				{/if}
			{/each}
			<p class="max-w-md text-sm text-muted">{MATCH_CHARTS_NOTE}</p>
		</div>
	{/if}
</Section>
