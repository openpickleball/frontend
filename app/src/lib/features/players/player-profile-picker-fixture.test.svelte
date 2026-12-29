<script lang="ts">
	// A player's Insights page as the route puts it together, with the picker driving the rating
	// history chart in `history`, for the browser tests.
	import type { FormatPick } from './format-pick.svelte.js';
	import type { GroupStandingView } from './group-standing-view.svelte.js';
	import PlayerDetail from './player-detail.svelte';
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
		pick,
		standing = false
	}: {
		code: string;
		deps: PlayerProfileDeps;
		stats: PlayerStatsView;
		series: RatingHistorySeries;
		pick: FormatPick;
		/** Where you stand, as on your own Insights page. */
		standing?: GroupStandingView | false;
	} = $props();
</script>

<PlayerProfile {code} {deps} {stats} {pick} {standing} detail={PlayerDetail}>
	{#snippet history(profile)}
		<PlayerRatingHistory {series} player={profile.code} mine={null} format={pick.format} />
	{/snippet}
</PlayerProfile>
