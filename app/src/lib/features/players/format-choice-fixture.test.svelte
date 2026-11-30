<script lang="ts">
	// Stats and the Rating history chart sharing one format choice, as a player's profile puts them
	// together, for the browser tests.
	import { FormatChoice } from './format-choice.svelte.js';
	import FormatStats from './format-stats.svelte';
	import PlayerRatingHistory from './player-rating-history.svelte';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	let { stats, series }: { stats: PlayerStatsView; series: RatingHistorySeries } = $props();

	const choice = new FormatChoice(
		() => stats.stats?.formats ?? null,
		() => series.items,
		{ breakdown: false }
	);
</script>

<FormatStats view={stats} name="Oren Quill" breakdown={false} reliability={false} {choice} />
<PlayerRatingHistory {series} player="P-9HJD-3XK0" mine={null} {choice} />
