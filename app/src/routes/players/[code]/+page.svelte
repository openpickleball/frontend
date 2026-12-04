<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { PlayerMatchFeed, PlayerMatches, backLink } from '#lib/features/matches/index.js';
	import {
		FormatPick,
		HeadToHeadView,
		PartnerStatsView,
		PlayerProfile,
		PlayerRatingHistory,
		PlayerStatsView,
		RatingHistorySeries,
		combineSections,
		myCode,
		ownPlayerCode,
		playerBackTarget,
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
	// One picker for the tile, Stats and the chart: Singles or Doubles, opening on Doubles
	// (frontend#408).
	const pick = new FormatPick({ breakdown: false });
	// The partners and your record with the player are the players feature's own too, read from
	// your side with your code: the one already known, or else a read of your player. It never
	// creates one, and a failed read shows in the section with Try again.
	const partners = new PartnerStatsView();
	const headToHead = new HeadToHeadView({ viewer: () => ownPlayerCode(myCode.code) });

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
	{partners}
	{headToHead}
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
	<!-- Right after Stats. The picker drives both. Head-to-head and Partners come next, then the
	     matches. -->
	{#snippet history(profile)}
		<PlayerRatingHistory {series} player={profile.code} {mine} format={pick.format} />
	{/snippet}
	{#snippet children(profile)}
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
