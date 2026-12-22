<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ChartUnlock } from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import CloseGames from './close-games.svelte';
	import { HOW_YOU_PLAY_NOTE, HOW_YOU_PLAY_TITLE, noMatches } from './how-you-play.js';
	import type { InsightsSummaryView } from './insights-summary.svelte.js';
	import PointsWon from './points-won.svelte';
	import StatsAlert from './stats-alert.svelte';

	/**
	 * "How you play" on your own Insights page (frontend#788): a group per question about your
	 * matches in the picked format. Plain counts with no rating, so it has no Demonstration label.
	 */
	let { view }: { /** The parent owns it and loads it. */ view: InsightsSummaryView } = $props();

	let root = $state<HTMLElement | null>(null);
	// The charts' labels are in rem and their drawings in pixels, so they need the text's size.
	let rem = $state(16);

	// Try again is gone while it loads again, so put focus on the section once it settles, not let
	// it fall to the page body. A dropped retry (the page moved on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		root?.focus();
	}
</script>

{#if view.status !== 'idle'}
	<Section bind:ref={root} title={HOW_YOU_PLAY_TITLE} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your close games and points didn't load."
				offline="Your close games and points need a connection."
				onretry={retry}
			/>
		{:else if view.status === 'loading' || !view.summary}
			<LoadingState label="Loading how you play…" />
		{:else if view.summary.matches.length === 0}
			<ChartUnlock
				{...noMatches(view.summary.format)}
				action={{ href: resolve(ROUTES.record), label: 'Record a match' }}
			/>
		{:else}
			{@const { format, matches, closeGames, points } = view.summary}
			<div class="relative grid min-w-0 gap-8">
				<!-- One rem wide, to read the text size from. -->
				<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
				<CloseGames part={closeGames} {format} {rem} />
				<PointsWon part={points} {matches} {format} {rem} />
				<p class="max-w-md text-sm text-muted">{HOW_YOU_PLAY_NOTE}</p>
			</div>
		{/if}
	</Section>
{/if}
