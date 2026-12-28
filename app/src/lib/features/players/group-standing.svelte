<script lang="ts">
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { GROUPS_NOTE, groupParts, hasStanding } from './group-standing.js';
	import type { GroupStandingView } from './group-standing-view.svelte.js';
	import StatsAlert from './stats-alert.svelte';

	/**
	 * Your age group and your division in "Where you stand" (frontend#1001): a standing or a reason
	 * for each, as sent, under the bar or without it. The section shows it only while there is
	 * something to say, and owns what happens after Try again.
	 */
	let {
		view,
		hasBar,
		onretry
	}: {
		view: GroupStandingView;
		/** The bar is above it. */
		hasBar: boolean;
		onretry: () => void;
	} = $props();
</script>

{#if view.status === 'error'}
	<StatsAlert
		kind={view.errorKind}
		failed="Your age group and division didn't load."
		offline="Your age group and division need a connection."
		{onretry}
	/>
{:else if view.answer}
	{#each groupParts(view.answer) as part (part.title)}
		<ChartGroup
			title={part.title}
			state={part.standing ? 'full' : 'empty'}
			summary={part.text}
			unlock={{ text: part.text }}
			note={part.note}
		/>
	{/each}
	{#if hasStanding(view.answer)}
		<p class="max-w-md text-sm text-muted">{GROUPS_NOTE}</p>
	{/if}
{:else}
	<!-- Room for an answer with reasons: two groups under the bar, one joined without it. More room, as
	     for two standings, would make the page jump up after a 404. -->
	<LoadingState
		label="Loading your age group and division…"
		class="content-start {hasBar ? 'min-h-32' : 'min-h-12'}"
	/>
{/if}
