<script lang="ts">
	import { untrack } from 'svelte';
	import { Section } from '#lib/ui/section/index.js';
	import { myCode } from './my-code.svelte.js';
	import { MyRatings } from './my-ratings.svelte.js';
	import OwnCodeGate from './own-code-gate.svelte';
	import RatingHistory from './rating-history.svelte';
	import RatingHistoryChart from './rating-history-chart.svelte';
	import { chartFormats } from './rating-history-chart.js';
	import { RatingHistorySeries } from './rating-history-series.svelte.js';
	import { RatingHistoryView } from './rating-history.svelte.js';
	import RatingsCard from './ratings-card.svelte';

	const ratings = new MyRatings();
	const history = new RatingHistoryView();
	// The whole history for the chart, read apart from the list's pages of 5.
	const series = new RatingHistorySeries();
	// The chart shows nothing when there is nothing to plot, and the list below says so. Then the
	// list sits right under the section title and drops its own line.
	const chartShown = $derived(
		series.status === 'loading' ||
			series.status === 'error' ||
			(series.status === 'ready' && chartFormats(series.items).length > 0)
	);

	$effect(() => {
		const code = myCode.code;
		untrack(() => {
			void ratings.load(code);
			void history.load(code);
			void series.load(code);
		});
		return () => {
			ratings.cancel();
			history.cancel();
			series.cancel();
		};
	});
</script>

<div class="pt-4">
	<h1 class="page-title">Ratings</h1>
</div>

<!-- Each section brings its own space above. -->
<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your ratings…"
	signedOut="Sign in to see your ratings."
	errorText="We can't reach the server, so we can't load your ratings. Check your connection and try again."
>
	{#snippet children(code)}
		<RatingsCard
			title="Current ratings"
			prominent
			ratings={ratings.ratings}
			loading={ratings.loading}
			failed={ratings.failed}
		/>
		<Section title="Rating history" tabindex={-1} class="outline-none">
			<div class="grid gap-8">
				<RatingHistoryChart {series} linkMatches variant="tab" />
				<RatingHistory
					{history}
					underTitle={!chartShown}
					onpage={(offset) => void history.load(code, offset)}
				/>
			</div>
		</Section>
	{/snippet}
</OwnCodeGate>
