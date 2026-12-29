<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FormatPick } from './format-pick.svelte.js';
	import FormatPicker from './format-picker.svelte';
	import FormatStats from './format-stats.svelte';
	import type { GroupStandingView } from './group-standing-view.svelte.js';
	import HeadToHead from './head-to-head.svelte';
	import type { HeadToHeadView, PartnerStatsView } from './partner-stats.svelte.js';
	import type { PlayerProfileView } from './player-profile.svelte.js';
	import PlayerStanding from './player-standing.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { PlayerProfile } from './types.js';

	/**
	 * The parts `PlayerProfile` shows only on a detail page, such as Insights. Each of those pages
	 * passes it as `detail`, so it arrives with the page and a profile never downloads it. The props
	 * are `PlayerProfile`'s own, which describes them.
	 */
	let {
		profile,
		ratings,
		yours,
		pick,
		fixedPick,
		fixedHint,
		standing,
		history,
		stats,
		statsAside,
		headToHead,
		partners
	}: {
		profile: PlayerProfile;
		ratings: PlayerProfileView['ratings'];
		/** The page is the signed-in player's own, as they see it. */
		yours: boolean;
		pick?: FormatPick;
		fixedPick: boolean;
		fixedHint?: string;
		/** Your age group and division for "Where you stand", or false for no such section. */
		standing: GroupStandingView | false;
		history?: Snippet<[PlayerProfile]>;
		stats?: PlayerStatsView;
		statsAside?: Snippet;
		headToHead?: HeadToHeadView;
		partners?: PartnerStatsView;
	} = $props();
</script>

{#if pick}
	<FormatPicker {pick} fixed={fixedPick} {fixedHint} />
{/if}
{#if standing && pick}
	<PlayerStanding
		rating={ratings?.ratings.find((one) => one.format === pick.format)}
		format={pick.format}
		groups={standing}
	/>
{/if}
{@render history?.(profile)}
{#if stats}
	<!-- Singles and Doubles only (maintainer rule, 2026-11-29), and no reliability of the player's
	     own. -->
	<FormatStats
		view={stats}
		{yours}
		name={profile.displayName}
		format={pick?.format}
		aside={statsAside}
	/>
{/if}
{#if headToHead}
	<HeadToHead view={headToHead} {partners} name={profile.displayName} format={pick?.format} />
{/if}
