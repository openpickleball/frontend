<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { PlayerMatchFeed, PlayerMatches, backLink } from '#lib/features/matches/index.js';
	import {
		FormatPick,
		PlayerProfile,
		PlayerStatsView,
		combineSections,
		myCode,
		playerBackTarget,
		viewerCode
	} from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// The match feed is its own feature, which already uses players, so the page puts the two
	// together. The profile loads the feed's first page with the ratings, waits for it, loads it
	// again on Try again, and cancels it when it goes away.
	const feed = new PlayerMatchFeed();
	const section = combineSections(feed);
	// The stats are the players feature's own, so the profile loads and waits for them itself.
	const stats = new PlayerStatsView();
	// One picker for the tile and the quick stats: Singles or Doubles, opening on Doubles
	// (frontend#408).
	const pick = new FormatPick({ breakdown: false });
	// Back to where the player came from: Profile, Players, a match or another profile. It shows
	// while the page loads and when the load fails, so it lives here, not in the profile.
	const paths = () => ({ profile: resolve(ROUTES.profile), players: resolve(ROUTES.players) });
	const back = backLink(
		() => ({ href: paths().players, label: 'Players', back: false }),
		(arrival) => playerBackTarget(arrival, paths())
	);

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

<div class="pt-4">
	<Button
		variant="link"
		href={back.current.href}
		onclick={back.follow}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />{back.current.label}
	</Button>
</div>

<PlayerProfile
	code={params.code}
	{section}
	{stats}
	{pick}
	ratingsHref={resolve(ROUTES.playerRatings, { code: params.code })}
	loadingDelay={250}
>
	<!-- On your own page only, and only a note: the page hides nothing by your settings. -->
	{#snippet note(profile)}
		{#if mine && mine === profile.code}
			<p class="mt-8 max-w-md text-muted" data-testid="own-profile-note">
				You see everything here. Others see what your privacy settings allow.
				<a href={resolve(ROUTES.profilePrivacy)} class="text-secondary underline">
					Privacy settings
				</a>
			</p>
		{/if}
	{/snippet}
	{#snippet children(profile)}
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
