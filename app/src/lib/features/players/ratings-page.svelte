<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { FormatPick } from './format-pick.svelte.js';
	import FormatPicker from './format-picker.svelte';
	import FormatStats from './format-stats.svelte';
	import { myCode } from './my-code.svelte.js';
	import { MyRatings } from './my-ratings.svelte.js';
	import OwnCodeGate from './own-code-gate.svelte';
	import RatingHistoryChart from './rating-history-chart.svelte';
	import { chartFormats } from './rating-history-chart.js';
	import { RatingHistorySeries } from './rating-history-series.svelte.js';
	import RatingsCard from './ratings-card.svelte';
	import { PlayerStatsView } from './stats.svelte.js';

	let {
		pick = new FormatPick({ division: () => myCode.division }),
		ratings = new MyRatings(),
		series = new RatingHistorySeries(),
		stats = new PlayerStatsView()
	}: {
		/**
		 * The format the page shows, picked at the top (frontend#408). The route passes one that
		 * opens on the format in the address, so the pick survives a visit to Rating history.
		 */
		pick?: FormatPick;
		/** The current ratings. For tests: the page loads the real ones. */
		ratings?: MyRatings;
		/** The whole history for the chart. For tests, as `ratings`. */
		series?: RatingHistorySeries;
		/** The stats per format. For tests, as `ratings`. */
		stats?: PlayerStatsView;
	} = $props();

	// With nothing to plot in any format, the section says so in place of the chart and the link.
	const nothingYet = $derived(series.status === 'ready' && chartFormats(series.items).length === 0);
	// A 404 (never for your own history) leaves the section out.
	const historyShown = $derived(series.status !== 'idle' && series.status !== 'hidden');

	$effect(() => {
		const code = myCode.code;
		untrack(() => {
			void ratings.load(code);
			void series.load(code);
			void stats.load(code);
		});
		return () => {
			ratings.cancel();
			series.cancel();
			stats.cancel();
		};
	});
</script>

{#snippet historyLink()}
	<!-- Every change in the picked format, on a page of its own. -->
	<Button href={`${resolve(ROUTES.ratingHistory)}${pick.query}`} variant="link">
		See what changed each rating
		<ArrowRightIcon aria-hidden="true" />
	</Button>
{/snippet}

<div class="pt-4">
	<!-- Takes focus when what had it goes away. -->
	<h1 tabindex="-1" class="page-title outline-none">Ratings</h1>
</div>

<!-- Each section brings its own space above. -->
<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your ratings…"
	signedOut="Sign in to see your ratings."
	errorText="We can't reach the server, so we can't load your ratings. Check your connection and try again."
>
	<!-- One picker drives the tile, Stats and the chart. -->
	<FormatPicker {pick} />
	<RatingsCard
		title="Current rating"
		prominent
		format={pick.format}
		ratings={ratings.ratings}
		loading={ratings.loading}
		failed={ratings.failed}
	/>
	<FormatStats view={stats} format={pick.format} />
	{#if historyShown}
		<Section
			title="Rating history"
			tabindex={-1}
			class="outline-none"
			aside={nothingYet ? undefined : historyLink}
		>
			{#if nothingYet}
				<p class="max-w-md text-muted">
					Nothing has changed your ratings yet. They change after your confirmed matches.
				</p>
			{:else}
				<RatingHistoryChart {series} linkMatches variant="tab" format={pick.format} />
			{/if}
		</Section>
	{/if}
</OwnCodeGate>
