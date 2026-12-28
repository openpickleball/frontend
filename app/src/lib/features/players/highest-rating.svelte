<script lang="ts">
	import { tick } from 'svelte';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { FormatGroup } from './format-pick.svelte.js';
	import {
		HIGHEST_NOTE,
		HIGHEST_TITLE,
		highestRows,
		noHighestRating,
		reachedText,
		reliabilityText
	} from './highest-rating.js';
	import type { OwnInsightView } from './own-insight-view.svelte.js';
	import { formatRating } from './ratings.js';
	import StatsAlert from './stats-alert.svelte';
	import type { PeakRatings } from './types.js';

	/**
	 * "Highest rating" on any player's Insights page (frontend#365): the highest rating of the last
	 * 12 months and the lifetime high in the picked format, as sent. One answer holds both formats,
	 * so a pick reads nothing. It is the one place that shows a reliability as a number, because a
	 * highest rating has no level. On a 404 the section is left out, with no word about why.
	 */
	let {
		view,
		format,
		yours
	}: {
		/** The parent owns it and loads it. */
		view: OwnInsightView<PeakRatings>;
		/** The format the page's picker shows. */
		format: FormatGroup;
		/** The page is the signed-in player's own, as they see it, so the label may say "your". */
		yours: boolean;
	} = $props();

	const rows = $derived(view.answer ? highestRows(view.answer, format) : []);
	let root = $state<HTMLElement | null>(null);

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
	{#if rows.some((row) => row.high?.demonstration)}<DemonstrationBadge {yours} />{/if}
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section
		bind:ref={root}
		title={HIGHEST_TITLE}
		{tag}
		tabindex={-1}
		class="outline-none"
		data-testid="highest-rating"
	>
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Highest rating didn't load."
				offline="Highest rating needs a connection."
				onretry={retry}
			/>
		{:else if !view.answer}
			<LoadingState label="Loading highest rating…" />
		{:else if rows.length === 0}
			<p class="max-w-md text-muted">{noHighestRating(view.answer, format)}</p>
		{:else}
			<!-- A container, so the highs count columns by the width they have, not the window's. -->
			<div class="@container grid gap-4">
				<dl class="grid gap-4 @md:grid-cols-2">
					{#each rows as row (row.label)}
						<div class="grid content-start gap-1">
							<dt class="text-sm text-muted">{row.label}</dt>
							{#if row.high}
								{const reached = $derived(reachedText(row.high))}
								<dd class="text-xl font-semibold text-secondary tabular-nums">
									{formatRating(row.high.rating)}
								</dd>
								{#if reached}<dd class="text-sm text-muted">{reached}</dd>{/if}
								<dd class="text-sm text-muted">{reliabilityText(row.high)}</dd>
							{:else}
								<dd class="text-secondary">{row.text}</dd>
							{/if}
						</div>
					{/each}
				</dl>
				<p class="max-w-md text-sm text-muted">{HIGHEST_NOTE}</p>
			</div>
		{/if}
	</Section>
{/if}
