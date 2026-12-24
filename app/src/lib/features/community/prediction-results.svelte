<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { StatsAlert } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ChartHowLink, ChartNumbers, ChartSummary, ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { NEW_TAB } from '#lib/ui/legal.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import PredictionChart from './prediction-chart.svelte';
	import {
		HOW_TO_READ,
		LIMITS_TITLE,
		PREDICTIONS_EMPTY,
		PREDICTIONS_LABEL,
		PREDICTIONS_LABEL_TEXT,
		PREDICTIONS_SPARSE,
		PREDICTIONS_TABLE_CAPTION,
		PREDICTIONS_TITLE,
		PREDICTION_COLUMNS,
		predictionNote,
		predictionRows,
		predictionSource,
		predictionState,
		predictionSummary
	} from './predictions.js';
	import { fetchPredictionResults } from './services.js';
	import { StatRead } from './stat-read.svelte.js';
	import type { PredictionResults } from './types.js';

	/**
	 * "How our predictions turned out" on the Community page (frontend#794): the published test of
	 * the engine's predictions, with where the numbers come from and what they don't show always in
	 * view. It composes the chart parts itself, because `ChartSection` has no loading or error state
	 * and no place for the limits or a second link.
	 */
	let {
		fetch = fetchPredictionResults
	}: {
		/** A seam for tests. */
		fetch?: () => Promise<PredictionResults>;
	} = $props();

	const view = new StatRead(untrack(() => fetch));
	onMount(() => {
		void view.load();
		return () => view.cancel();
	});

	const shown = $derived(view.value && view.value.groups.length > 0 ? view.value : null);

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the results load again, so put focus on the section once they settle,
	// not let it fall to the page body. A dropped retry (the player left the page) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		root?.focus();
	}
</script>

{#snippet tag()}
	{#if shown?.demonstration}
		<DemonstrationBadge label={PREDICTIONS_LABEL} text={PREDICTIONS_LABEL_TEXT} />
	{/if}
{/snippet}

<Section bind:ref={root} title={PREDICTIONS_TITLE} tabindex={-1} class="outline-none" {tag}>
	{#if view.status === 'loading'}
		<LoadingState label="Loading the prediction results…" />
	{:else if view.status === 'error'}
		<StatsAlert
			kind={view.errorKind}
			failed="The prediction results didn't load."
			offline="The prediction results need a connection."
			onretry={retry}
		/>
	{:else if !shown}
		<ChartUnlock text={PREDICTIONS_EMPTY} />
	{:else}
		<div class="grid min-w-0 gap-8">
			<div class="grid min-w-0 gap-4">
				<div class="grid gap-2">
					<ChartSummary
						text={predictionState(shown.groups) === 'sparse'
							? PREDICTIONS_SPARSE
							: predictionSummary(shown.groups)}
					/>
					<p class="max-w-md text-muted">{predictionSource(shown)}</p>
				</div>
				<PredictionChart groups={shown.groups} />
				<div class="grid max-w-md gap-2">
					<p>{HOW_TO_READ}</p>
					<p class="text-sm text-muted">{predictionNote(shown)}</p>
				</div>
			</div>
			{#if shown.limits.length > 0}
				<div class="grid max-w-md gap-2">
					<h3 class="text-base font-semibold text-secondary">{LIMITS_TITLE}</h3>
					<ul class="grid list-disc gap-2 pl-5 text-muted" data-testid="prediction-limits">
						{#each shown.limits as limit (limit)}
							<li>{limit}</li>
						{/each}
					</ul>
				</div>
			{/if}
			<div class="grid min-w-0 gap-4">
				<ChartNumbers
					caption={PREDICTIONS_TABLE_CAPTION}
					columns={PREDICTION_COLUMNS}
					rows={predictionRows(shown.groups)}
				/>
				<ChartHowLink href={shown.methodUrl} />
				<div>
					<Button
						variant="link"
						href={shown.reportUrl}
						target="_blank"
						rel="noopener"
						class="whitespace-normal"
					>
						Read the report<span class="sr-only">{NEW_TAB}</span>
						<ArrowRightIcon aria-hidden="true" />
					</Button>
				</div>
			</div>
		</div>
	{/if}
</Section>
