<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { StatsAlert } from '#lib/features/players/index.js';
	import { ChartGroup, ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Disclosure } from '#lib/ui/disclosure/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import CountBars from './count-bars.svelte';
	import {
		LIVE_COLUMNS,
		LIVE_INTRO,
		LIVE_LABEL,
		LIVE_LABEL_TEXT,
		LIVE_TITLE,
		METHOD_TITLE,
		TURNOUT_CAPTION,
		TURNOUT_TITLE,
		UNDERDOG,
		UPSETS_CAPTION,
		UPSETS_TITLE,
		UPSET_COLUMNS,
		hiddenBars,
		hiddenDots,
		liveNote,
		liveRows,
		liveState,
		liveSummary,
		liveUnlock,
		ratedGroups,
		upsetBars,
		upsetSummary
	} from './live-predictions.js';
	import PredictionChart from './prediction-chart.svelte';
	import { HOW_TO_READ } from './predictions.js';
	import { GROUPS_EMPTY } from './rating-groups.js';
	import { fetchLivePredictions } from './services.js';
	import { StatRead } from './stat-read.svelte.js';
	import type { LiveChart, LivePredictions } from './types.js';

	/**
	 * "Predictions in OPEN's matches" on the Community page (frontend#803): how often the engine's
	 * predictions came true in the matches recorded in OPEN, and how often the underdog wins. It is
	 * apart from the published test, because the engine settings differ. Each chart has a state of
	 * its own.
	 */
	let {
		fetch = fetchLivePredictions
	}: {
		/** A seam for tests. */
		fetch?: () => Promise<LivePredictions>;
	} = $props();

	const view = new StatRead(untrack(() => fetch));
	onMount(() => {
		void view.load();
		return () => view.cancel();
	});

	const live = $derived(view.value?.live ?? null);
	const upsets = $derived(view.value?.upsets ?? null);
	const full = $derived([live, upsets].filter((chart) => chart !== null && !chart.sparse));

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
	{#if full.some((chart) => chart?.demonstration)}
		<DemonstrationBadge label={LIVE_LABEL} text={LIVE_LABEL_TEXT} />
	{/if}
{/snippet}

{#snippet method(chart: LiveChart | null, title: string)}
	<!-- The API sends the method of a sparse chart too, when there is no chart to explain. -->
	{#if chart && !chart.sparse && chart.method.length > 0}
		<Disclosure title={METHOD_TITLE} about={title}>
			<ul class="grid max-w-md list-disc gap-2 pl-5 text-muted">
				{#each chart.method as sentence (sentence)}
					<li>{sentence}</li>
				{/each}
			</ul>
		</Disclosure>
	{/if}
{/snippet}

<Section bind:ref={root} title={LIVE_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if view.status === 'loading'}
		<LoadingState label="Loading the predictions in OPEN's matches…" />
	{:else if view.status === 'error'}
		<StatsAlert
			kind={view.errorKind}
			failed="The predictions in OPEN's matches didn't load."
			offline="The predictions in OPEN's matches need a connection."
			onretry={retry}
		/>
	{:else if !live && !upsets}
		<ChartUnlock text={GROUPS_EMPTY} />
	{:else}
		<div class="grid min-w-0 gap-8">
			{#if full.length > 0}<p class="max-w-md text-muted">{LIVE_INTRO}</p>{/if}
			<div class="grid min-w-0 gap-4">
				<ChartGroup
					title={TURNOUT_TITLE}
					state={liveState(live)}
					summary={live ? liveSummary(live.groups) : undefined}
					caption={TURNOUT_CAPTION}
					columns={LIVE_COLUMNS}
					rows={live ? liveRows(live.groups) : undefined}
					unlock={liveUnlock(live)}
					note={liveNote(live)}
				>
					{const rated = $derived(ratedGroups(live?.groups ?? []))}
					{#if live && rated.length > 0}
						{const hidden = $derived(hiddenDots(live.groups))}
						<PredictionChart groups={rated} />
						<div class="grid max-w-md gap-2">
							<p>{HOW_TO_READ}</p>
							{#if hidden}<p class="text-sm text-muted">{hidden}</p>{/if}
						</div>
					{/if}
				</ChartGroup>
				{@render method(live, TURNOUT_TITLE)}
			</div>
			<div class="grid min-w-0 gap-4">
				<ChartGroup
					title={UPSETS_TITLE}
					state={liveState(upsets)}
					summary={upsets ? upsetSummary(upsets.groups) : undefined}
					caption={UPSETS_CAPTION}
					columns={UPSET_COLUMNS}
					rows={upsets ? liveRows(upsets.groups) : undefined}
					unlock={liveUnlock(upsets)}
					note={liveNote(upsets)}
				>
					{#if upsets && ratedGroups(upsets.groups).length > 0}
						{const hidden = $derived(hiddenBars(upsets.groups))}
						<CountBars caption={UPSETS_CAPTION} rows={upsetBars(upsets.groups)} />
						<div class="grid max-w-md gap-2">
							<p>{UNDERDOG}</p>
							{#if hidden}<p class="text-sm text-muted">{hidden}</p>{/if}
						</div>
					{/if}
				</ChartGroup>
				{@render method(upsets, UPSETS_TITLE)}
			</div>
		</div>
	{/if}
</Section>
