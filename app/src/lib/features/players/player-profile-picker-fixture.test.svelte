<script lang="ts">
	// A player's Ratings and stats page as the route puts it together, with the picker driving the rating
	// history chart in `history`, for the browser tests.
	import type { FormatPick } from './format-pick.svelte.js';
	import PlayerProfile from './player-profile.svelte';
	import type { PlayerProfileDeps } from './player-profile.svelte.js';
	import PlayerRatingHistory from './player-rating-history.svelte';
	import type { RatingHistorySeries } from './rating-history-series.svelte.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	let {
		code,
		deps,
		stats,
		series,
		pick
	}: {
		code: string;
		deps: PlayerProfileDeps;
		stats: PlayerStatsView;
		series: RatingHistorySeries;
		pick: FormatPick;
	} = $props();
</script>

<PlayerProfile {code} {deps} {stats} {pick} detail>
	{#snippet history(profile)}
		<PlayerRatingHistory {series} player={profile.code} mine={null} format={pick.format} />
	{/snippet}
</PlayerProfile>
