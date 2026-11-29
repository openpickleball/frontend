<script lang="ts">
	import { untrack } from 'svelte';
	import { PlayerMatchFeed, PlayerMatches } from '#lib/features/matches/index.js';
	import {
		PlayerProfile,
		PlayerRatingHistory,
		RatingHistorySeries,
		combineSections,
		myCode
	} from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// The match feed is its own feature, which already uses players, so the page puts the two
	// together. The profile loads the rating history and the feed's first page with the ratings,
	// waits for both, loads both again on Try again, and cancels both when it goes away.
	const series = new RatingHistorySeries();
	const feed = new PlayerMatchFeed();
	const section = combineSections(series, feed);

	// Your own profile links each point to its match, so the page needs your code. Ask for it as
	// every signed-in screen does, when nothing has asked yet. Until then, nothing links.
	$effect(() => {
		if (myCode.status === 'idle') untrack(() => void myCode.load());
	});
</script>

<PlayerProfile code={params.code} {section}>
	{#snippet children(profile)}
		<PlayerRatingHistory {series} player={profile.code} mine={myCode.code} />
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
