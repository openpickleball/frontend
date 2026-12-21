<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import {
		PlayerMatchFeed,
		PlayerMatches,
		listPlayerMatches
	} from '#lib/features/matches/index.js';
	import {
		CompareAction,
		PlayerProfile,
		PlayerStatsView,
		combineSections,
		fetchPlayerStats,
		pageOwner,
		playerTrail
	} from '#lib/features/players/index.js';
	import { SimplePlayerView, simpleView } from '#lib/features/simple-view/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// Your own profile here is always the preview of what other players see: Home is your view
	// (frontend#467). Every read below asks for that, and waits until it is known whose page it is.
	const owner = pageOwner({ code: () => params.code, asked: () => true });

	// The match feed is its own feature, which already uses players, so the page puts the two
	// together. The profile loads the feed's first page with the ratings, waits for it, loads it
	// again on Try again, and cancels it when it goes away.
	const feed = new PlayerMatchFeed((code, offset) =>
		listPlayerMatches(code, offset, { viewAs: owner.viewAs })
	);
	const section = combineSections(feed);
	// The stats are the players feature's own, so the profile loads and waits for them itself.
	const stats = new PlayerStatsView((code) => fetchPlayerStats(code, { viewAs: owner.viewAs }));
</script>

<!-- In Simple view a player has the Simple page (frontend#762), with the same owner, so your own
	code is the preview there too. Each player gets their own Simple page. -->
{#if simpleView.active}
	{#key params.code}<SimplePlayerView code={params.code} {owner} />{/key}
{:else}
	<PlayerProfile
		code={params.code}
		{section}
		{stats}
		ratingsHref={`${resolve(ROUTES.playerInsights, { code: params.code })}${owner.query('')}`}
		loadingDelay={250}
		viewer={owner.viewer}
		{owner}
	>
		{#snippet trail(profile)}
			<Trail
				items={playerTrail({ own: false, code: params.code, name: profile?.displayName ?? null })}
			/>
		{/snippet}
		<!-- Compare with you, on another player's profile only. -->
		{#snippet note(profile)}
			<CompareAction code={profile.code} viewer={owner.viewer} />
		{/snippet}
		{#snippet children(profile)}
			<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
		{/snippet}
	</PlayerProfile>
{/if}
