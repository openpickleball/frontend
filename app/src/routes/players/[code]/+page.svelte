<script lang="ts">
	import { untrack } from 'svelte';
	import { PlayerMatchFeed, PlayerMatches } from '#lib/features/matches/index.js';
	import {
		FormatChoice,
		HeadToHeadView,
		PartnerStatsView,
		PlayerProfile,
		PlayerRatingHistory,
		PlayerStatsView,
		RatingHistorySeries,
		combineSections,
		myCode,
		ownPlayerCode,
		viewerCode
	} from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// The match feed is its own feature, which already uses players, so the page puts the two
	// together. The profile loads the rating history and the feed's first page with the ratings,
	// waits for both, loads both again on Try again, and cancels both when it goes away.
	const series = new RatingHistorySeries();
	const feed = new PlayerMatchFeed();
	const section = combineSections(series, feed);
	// The stats are the players feature's own, so the profile loads and waits for them itself.
	const stats = new PlayerStatsView();
	// One format at a time for Stats and the chart, Singles and Doubles only (frontend#398).
	const choice = new FormatChoice(
		() => stats.stats?.formats ?? null,
		() => series.items,
		{ breakdown: false }
	);
	// The partners and your record with the player are the players feature's own too, read from
	// your side with your code: the one already known, or else a read of your player. It never
	// creates one, and a failed read shows in the section with Try again.
	const partners = new PartnerStatsView();
	const headToHead = new HeadToHeadView({ viewer: () => ownPlayerCode(myCode.code) });

	// Your own profile links each point to its match, so the page needs your code: the one already
	// known, or else a read of your player. It never creates one. Until it answers, nothing links.
	let mine = $state<string | null>(null);
	$effect(() => {
		const known = myCode.code;
		let live = true;
		untrack(() => {
			void viewerCode(known).then((code) => {
				if (live) mine = code;
			});
		});
		return () => {
			live = false;
		};
	});
</script>

<PlayerProfile code={params.code} {section} {stats} {choice} {partners} {headToHead}>
	<!-- Right after Stats, whose format switcher drives the chart. Head-to-head and Partners come
	     next, then the matches. -->
	{#snippet history(profile)}
		<PlayerRatingHistory {series} player={profile.code} {mine} {choice} />
	{/snippet}
	{#snippet children(profile)}
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
