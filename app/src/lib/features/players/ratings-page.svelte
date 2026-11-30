<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { Section } from '#lib/ui/section/index.js';
	import { FormatChoice } from './format-choice.svelte.js';
	import FormatStats from './format-stats.svelte';
	import { myCode } from './my-code.svelte.js';
	import { MyRatings } from './my-ratings.svelte.js';
	import OwnCodeGate from './own-code-gate.svelte';
	import RatingHistory from './rating-history.svelte';
	import RatingHistoryChart from './rating-history-chart.svelte';
	import { chartFormats } from './rating-history-chart.js';
	import { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { RatingHistoryView } from './rating-history.svelte.js';
	import RatingsCard from './ratings-card.svelte';
	import { PlayerStatsView } from './stats.svelte.js';

	let {
		ratings = new MyRatings(),
		history = new RatingHistoryView(),
		series = new RatingHistorySeries(),
		stats = new PlayerStatsView(),
		moved
	}: {
		/** The current ratings. For tests: the page loads the real ones. */
		ratings?: MyRatings;
		/** The page of changes "What moved it" lists. For tests, as `ratings`. */
		history?: RatingHistoryView;
		/** The whole history for the chart, read apart from the list's pages of 5. For tests. */
		series?: RatingHistorySeries;
		/** The stats per format. For tests, as `ratings`. */
		stats?: PlayerStatsView;
		/**
		 * Draws "What moved it", given the page and how to load another. The route passes the
		 * matches feature's list, which links each match: that feature imports this one, never the
		 * other way. Without it, the plain list shows.
		 */
		moved?: Snippet<[{ history: RatingHistoryView; onpage: (offset: number) => void }]>;
	} = $props();

	// The chart shows nothing when there is nothing to plot, and "What moved it" says so. Then the
	// Rating history section is left out, so its title never stands over nothing.
	const chartShown = $derived(
		series.status === 'loading' ||
			series.status === 'error' ||
			(series.status === 'ready' && chartFormats(series.items).length > 0)
	);

	// One format at a time for Stats and the chart, picked with one switcher (frontend#398).
	const choice = new FormatChoice(
		() => stats.stats?.formats ?? null,
		() => series.items
	);

	$effect(() => {
		const code = myCode.code;
		untrack(() => {
			void ratings.load(code);
			void history.load(code);
			void series.load(code);
			void stats.load(code);
		});
		return () => {
			ratings.cancel();
			history.cancel();
			series.cancel();
			stats.cancel();
		};
	});
</script>

<div class="pt-4">
	<!-- Takes focus when what had it goes away, such as the chart's Try again once there is nothing
	     left to plot and its section is left out. -->
	<h1 tabindex="-1" class="page-title outline-none">Ratings</h1>
</div>

<!-- Each section brings its own space above. -->
<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your ratings…"
	signedOut="Sign in to see your ratings."
	errorText="We can't reach the server, so we can't load your ratings. Check your connection and try again."
>
	{#snippet children(code)}
		{@const onpage = (offset: number) => void history.load(code, offset)}
		<RatingsCard
			title="Current ratings"
			prominent
			ratings={ratings.ratings}
			loading={ratings.loading}
			failed={ratings.failed}
		/>
		<FormatStats view={stats} {choice} />
		{#if chartShown}
			<Section title="Rating history" tabindex={-1} class="outline-none">
				<RatingHistoryChart {series} linkMatches variant="tab" {choice} />
			</Section>
		{/if}
		<Section title="What moved it">
			{#if moved}
				{@render moved({ history, onpage })}
			{:else}
				<RatingHistory {history} {onpage} underTitle />
			{/if}
		</Section>
	{/snippet}
</OwnCodeGate>
