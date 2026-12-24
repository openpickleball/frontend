<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { StatsAlert } from '#lib/features/players/index.js';
	import { ChartGroup, ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import RatingGroupsChart from './rating-groups-chart.svelte';
	import {
		GROUPS_EMPTY,
		GROUPS_HOW_TO_READ,
		GROUPS_NOTE,
		GROUPS_TITLE,
		GROUP_CHARTS,
		groupsNote,
		groupsState,
		groupsSummary,
		groupsTable,
		groupsUnlock
	} from './rating-groups.js';
	import { fetchRatingGroups } from './services.js';
	import { StatRead } from './stat-read.svelte.js';
	import type { RatingGroups } from './types.js';

	/**
	 * "Ratings by age and gender" on the Community page (frontend#801): the median and the middle
	 * half of each group's ratings, in the picked format. One read has both formats, so a pick reads
	 * nothing again.
	 */
	let {
		format,
		fetch = fetchRatingGroups
	}: {
		/** The page's pick. */
		format: RatingGroups['format'];
		/** A seam for tests. */
		fetch?: () => Promise<RatingGroups[]>;
	} = $props();

	const view = new StatRead(untrack(() => fetch));
	onMount(() => {
		void view.load();
		return () => view.cancel();
	});

	const charts = $derived((view.value ?? []).filter((chart) => chart.format === format));
	const full = $derived(charts.filter((chart) => !chart.sparse));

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
	{#if full.some((chart) => chart.demonstration)}<DemonstrationBadge />{/if}
{/snippet}

<Section bind:ref={root} title={GROUPS_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if view.status === 'loading'}
		<LoadingState label="Loading ratings by age and gender…" />
	{:else if view.status === 'error'}
		<StatsAlert
			kind={view.errorKind}
			failed="Ratings by age and gender didn't load."
			offline="Ratings by age and gender need a connection."
			onretry={retry}
		/>
	{:else if charts.length === 0}
		<ChartUnlock text={GROUPS_EMPTY} />
	{:else}
		<div class="grid min-w-0 gap-8">
			{#if full.length > 0}<p class="max-w-md text-muted">{GROUPS_HOW_TO_READ}</p>{/if}
			{#each GROUP_CHARTS as { by, title } (by)}
				{const chart = $derived(charts.find((sent) => sent.by === by))}
				{#if chart}
					{const table = $derived(groupsTable(chart))}
					<ChartGroup
						{title}
						state={groupsState(chart)}
						summary={groupsSummary(chart)}
						{...table}
						unlock={groupsUnlock(chart)}
						note={groupsNote(chart)}
					>
						{#if !chart.sparse}<RatingGroupsChart {chart} caption={table.caption} />{/if}
					</ChartGroup>
				{:else}
					<ChartGroup {title} state={groupsState(chart)} unlock={groupsUnlock(chart)} />
				{/if}
			{/each}
			{#if full.length > 0}<p class="max-w-md text-sm text-muted">{GROUPS_NOTE}</p>{/if}
		</div>
	{/if}
</Section>
