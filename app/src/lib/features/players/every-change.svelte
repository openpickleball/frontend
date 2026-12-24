<script lang="ts">
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { untrack } from 'svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { Section } from '#lib/ui/section/index.js';
	import { FormatHistory } from './format-history.svelte.js';
	import RatingHistory from './rating-history.svelte';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import type { RatingFormat } from './types.js';

	/**
	 * "All changes", on the Insights history page: every rating change in the picked format,
	 * newest first, recounts and removals among the updates after a match, from the history the
	 * chart already read, in the existing change list. Each row shows the change as the backend
	 * sent it. On your own page a row for a match update opens that match.
	 */
	let {
		series,
		format,
		linkMatches = false,
		empty
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/** The format the page's picker shows. */
		format: RatingFormat;
		/**
		 * The viewer can open these matches: true on your own page. The backend shows a match page
		 * only to its players, so anyone else's rows stay plain.
		 */
		linkMatches?: boolean;
		/** What to say when there is no change in the format. */
		empty?: string;
	} = $props();

	const history = untrack(() => new FormatHistory(series, () => format));
	const onpage = (offset: number) => history.show(offset);

	// Each new pick starts on its first page.
	$effect(() => {
		void format;
		untrack(() => history.show(0));
	});
</script>

{#snippet tag()}
	{#if history.items.some((change) => change.demonstration)}
		<DemonstrationBadge yours={linkMatches} />
	{/if}
{/snippet}

{#if history.status !== 'idle' && history.status !== 'hidden'}
	<Section title="All changes" {tag} data-testid="every-change">
		<RatingHistory {history} {onpage} underTitle {empty}>
			{#snippet row(change, plain)}
				{#if linkMatches && change.match}
					<a
						href={resolve('/matches/[code]', { code: change.match })}
						class="group -mx-2 flex items-center gap-2 rounded-lg px-2 hover:bg-surface active:bg-surface"
						data-testid="history-match-link"
					>
						<div class="min-w-0 flex-1">{@render plain()}</div>
						<ChevronRight
							class="size-4 flex-none text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
							aria-hidden="true"
						/>
					</a>
				{:else}
					{@render plain()}
				{/if}
			{/snippet}
		</RatingHistory>
	</Section>
{/if}
