<script lang="ts">
	import { PlayerMatchFeed, PlayerMatches } from '#lib/features/matches/index.js';
	import { PlayerProfile } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// The match feed is its own feature, which already uses players, so the page puts the two
	// together. The profile loads the feed's first page with the ratings, waits for it, and
	// cancels it when it goes away.
	const feed = new PlayerMatchFeed();
</script>

<PlayerProfile code={params.code} section={feed}>
	{#snippet children(profile)}
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
