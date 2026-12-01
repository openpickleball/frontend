<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FormatHistory } from './format-history.svelte.js';
	import { FormatPick } from './format-pick.svelte.js';
	import { myCode } from './my-code.svelte.js';
	import OwnCodeGate from './own-code-gate.svelte';
	import RatingHistory from './rating-history.svelte';
	import { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { FORMAT_LABELS } from './ratings.js';

	/**
	 * The Rating history page (frontend#408): every change to the picked format's rating, newest
	 * first, 5 a page, with the format named under the title and no picker, with a back link to it that keeps
	 * the pick.
	 */
	let {
		pick = new FormatPick({ division: () => myCode.division }),
		series = new RatingHistorySeries(),
		list
	}: {
		/** The format to show. The route passes one that opens on the format in the address. */
		pick?: FormatPick;
		/** The whole history, read as the chart reads it. For tests: the page loads the real one. */
		series?: RatingHistorySeries;
		/**
		 * Draws the list, given the page, how to show another and the line for no change. The route
		 * passes the matches feature's list, which links each match: that feature imports this one,
		 * never the other way. Without it, the plain list shows.
		 */
		list?: Snippet<[{ history: FormatHistory; onpage: (offset: number) => void; empty: string }]>;
	} = $props();

	const history = untrack(() => new FormatHistory(series, () => pick.format));
	const onpage = (offset: number) => history.show(offset);
	const empty = $derived(`Nothing has changed your ${FORMAT_LABELS[pick.format]} rating yet.`);

	// Each new pick starts on its first page, even a format seen before.
	$effect(() => {
		void pick.format;
		untrack(() => history.show(0));
	});

	$effect(() => {
		const code = myCode.code;
		untrack(() => void series.load(code));
		return () => series.cancel();
	});
</script>

<!-- Inside pt-4, as the match page is, so the link and title line up. -->
<div class="pt-4">
	<Button
		variant="link"
		href={`${resolve(ROUTES.ratings)}${pick.query}`}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />Ratings
	</Button>
	<div class="pt-4">
		<h1 class="page-title">Rating history</h1>
		<p class="mt-2 text-muted" data-testid="history-format">{FORMAT_LABELS[pick.format]}</p>
		<p class="mt-2 max-w-md text-muted">
			What changed your rating, newest first. Open a match to see it.
		</p>
	</div>
</div>

<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your rating history…"
	signedOut="Sign in to see your rating history."
	errorText="We can't reach the server, so we can't load your rating history. Check your connection and try again."
>
	<div class="mt-8 grid gap-4">
		{#if list}
			{@render list({ history, onpage, empty })}
		{:else}
			<RatingHistory {history} {onpage} {empty} />
		{/if}
		{#if history.truncated}
			<p class="max-w-md text-sm text-muted">Showing the latest 500 changes.</p>
		{/if}
	</div>
</OwnCodeGate>
