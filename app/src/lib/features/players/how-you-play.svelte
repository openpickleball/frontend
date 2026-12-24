<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ChartUnlock } from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import CloseGames from './close-games.svelte';
	import Comebacks from './comebacks.svelte';
	import DecidingGames from './deciding-games.svelte';
	import FormatSplit from './format-split.svelte';
	import { HOW_YOU_PLAY_NOTE, HOW_YOU_PLAY_TITLE, noMatches } from './how-you-play.js';
	import type { InsightsSummaryView } from './insights-summary.svelte.js';
	import PointsWon from './points-won.svelte';
	import StatsAlert from './stats-alert.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import Streaks from './streaks.svelte';
	import type { Sharer } from './types.js';
	import Variety from './variety.svelte';

	/**
	 * "How you play" on your own Insights page (frontend#788, #789, #918): a group per question
	 * about your matches in the picked format, then one with both formats. Plain counts and shares of
	 * points with no rating, so it has no Demonstration label.
	 */
	let {
		view,
		stats,
		sharer
	}: {
		/** The parent owns it and loads it. */
		view: InsightsSummaryView;
		/** The page's own Stats, for Doubles and singles, which is left out without it. */
		stats?: PlayerStatsView;
		/** Only for a player who may share a card (`canShareCard`). No share button without it. */
		sharer?: Sharer;
	} = $props();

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
				failed="How you play didn't load."
				offline="How you play needs a connection."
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
			{const { format, matches, closeGames, comebacks, decidingGames, points, streaks, variety } =
				$derived(view.summary)}
			<div class="relative grid min-w-0 gap-8">
				<!-- One rem wide, to read the text size from. -->
				<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
				<CloseGames part={closeGames} {format} {rem} {sharer} />
				{#if comebacks}<Comebacks part={comebacks} {format} {rem} {sharer} />{/if}
				{#if decidingGames}<DecidingGames part={decidingGames} {format} {rem} {sharer} />{/if}
				<PointsWon part={points} {matches} {format} {rem} />
				<Streaks part={streaks} {matches} {format} {sharer} />
				<Variety part={variety} />
				{#if stats && stats.status !== 'idle' && stats.status !== 'hidden'}
					<FormatSplit view={stats} {rem} />
				{/if}
				<p class="max-w-md text-sm text-muted">{HOW_YOU_PLAY_NOTE}</p>
			</div>
		{/if}
	</Section>
{/if}
