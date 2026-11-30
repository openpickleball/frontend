<script lang="ts">
	import { parsePlayerCode } from '#lib/domain/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { FormatChoice } from './format-choice.svelte.js';
	import RatingHistoryChart from './rating-history-chart.svelte';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';

	/**
	 * The "Rating history" section of a player's profile, below the current ratings. The profile
	 * loads the series and waits for it, so this shows what came back. A 404 (an unknown code, an
	 * inactive account or a history the player keeps private, which the backend answers alike)
	 * leaves the section out and never says why. It charts only Singles and Doubles and shows no
	 * reliability: the profile shows that once, on the rating tiles (maintainer rules, 2026-11-29).
	 */
	let {
		series,
		player,
		mine,
		choice
	}: {
		/** The parent owns it and loads it. */
		series: RatingHistorySeries;
		/** The profile player's code, as the backend sent it. */
		player: string;
		/** The signed-in player's own code, or null while it is not known. */
		mine: string | null;
		/** The format shared with Stats above, so one switcher picks it for both (frontend#398). */
		choice?: FormatChoice;
	} = $props();

	// The backend shows a match page only to its players, so only your own points link to it.
	const own = $derived.by(() => {
		const parsed = parsePlayerCode(player);
		return mine !== null && parsed.ok && parsed.value === mine;
	});
</script>

{#if series.status !== 'hidden' && series.status !== 'idle'}
	<Section
		title="Rating history"
		tabindex={-1}
		class="outline-none"
		data-testid="player-rating-history"
	>
		<RatingHistoryChart
			{series}
			linkMatches={own}
			variant="profile"
			breakdown={false}
			reliability={false}
			{choice}
		/>
	</Section>
{/if}
