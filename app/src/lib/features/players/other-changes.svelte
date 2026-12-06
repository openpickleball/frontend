<script lang="ts">
	import { untrack } from 'svelte';
	import { Section } from '#lib/ui/section/index.js';
	import { FormatHistory } from './format-history.svelte.js';
	import RatingHistory from './rating-history.svelte';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import type { RatingFormat } from './types.js';

	/**
	 * "Other changes", on your own Ratings and stats page: the picked format's rating changes that
	 * did not come from a live update after a match (a recount or a removal), from the history the
	 * chart already read, in the existing change list. Left out until the history has loaded, and
	 * while there is none.
	 */
	let {
		series,
		format
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/** The format the page's picker shows. */
		format: RatingFormat;
	} = $props();

	const history = untrack(
		() =>
			new FormatHistory(
				series,
				() => format,
				(change) => change.kind !== 'live_update'
			)
	);
	const onpage = (offset: number) => history.show(offset);

	// Each new pick starts on its first page.
	$effect(() => {
		void format;
		untrack(() => history.show(0));
	});
</script>

{#if history.status === 'ready' && history.count > 0}
	<Section title="Other changes" data-testid="other-changes">
		<RatingHistory {history} {onpage} underTitle />
	</Section>
{/if}
