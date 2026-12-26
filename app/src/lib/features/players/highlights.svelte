<script lang="ts">
	import { tick } from 'svelte';
	import { ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import BestWins from './best-wins.svelte';
	import type { HighlightsView } from './highlights-view.svelte.js';
	import { HIGHLIGHTS_TITLE, highlightsNote, nothingCompared } from './highlights.js';
	import OpponentStrength from './opponent-strength.svelte';
	import StatsAlert from './stats-alert.svelte';
	import Upsets from './upsets.svelte';

	/**
	 * "Highlights" on your own Insights page (frontend#799): your upsets, your best wins and your
	 * results by opponent strength in the picked format, from one read. On a 404 the section is left
	 * out, with no word about why.
	 */
	let { view }: { /** The parent owns it and loads it. */ view: HighlightsView } = $props();

	const compared = $derived((view.answer?.matchesCompared ?? 0) > 0);
	let root = $state<HTMLElement | null>(null);
	// The bars' labels are in rem and their drawings in pixels, so they need the text's size.
	let rem = $state(16);

	// Try again is gone while it loads again, so put focus on the section once it settles. A 404
	// then leaves the section out, so focus goes to the page title. A dropped retry (the page moved
	// on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}
</script>

{#snippet tag()}
	{#if compared && view.answer?.demonstration}<DemonstrationBadge yours />{/if}
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section bind:ref={root} title={HIGHLIGHTS_TITLE} {tag} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your highlights didn't load."
				offline="Your highlights need a connection."
				onretry={retry}
			/>
		{:else if !view.answer}
			<LoadingState label="Loading your highlights…" />
		{:else if !compared}
			<ChartUnlock text={nothingCompared(view.answer)} />
		{:else}
			<!-- Another format starts with its lists closed. -->
			{#key view.answer.format}
				<div class="relative grid min-w-0 grid-cols-1 gap-8">
					<!-- One rem wide, to read the text size from. -->
					<span class="invisible absolute w-4" aria-hidden="true" bind:clientWidth={rem}></span>
					<Upsets part={view.answer.upsets} format={view.answer.format} />
					<BestWins part={view.answer.bestWins} format={view.answer.format} />
					<OpponentStrength highlights={view.answer} {rem} />
					<p class="max-w-md text-sm text-muted">{highlightsNote(view.answer)}</p>
				</div>
			{/key}
		{/if}
	</Section>
{/if}
