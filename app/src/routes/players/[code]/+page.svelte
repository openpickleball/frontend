<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { PlayerMatchFeed, PlayerMatches } from '#lib/features/matches/index.js';
	import {
		CompareAction,
		PlayerProfile,
		PlayerStatsView,
		combineSections,
		myCode,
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
	// The back link always goes to Players. It shows while the page loads and when the load fails,
	// so it lives here, not in the profile.

	// Your own profile links each point to its match, and only another player's picture can be
	// reported, so the page needs your code: the one already known, or else a read of your player.
	// It never creates one. Until it answers, nothing links and there is no Report picture.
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
		href={resolve(ROUTES.players)}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />Players
	</Button>
</div>

{#snippet ownCallout()}
	<Alert data-testid="own-profile-note">
		<InfoIcon aria-hidden="true" />
		<AlertTitle>This is your profile as other players see it.</AlertTitle>
		<AlertDescription>
			Go to <a href={resolve(ROUTES.home)} class="text-secondary underline">Home</a>, or change what
			others see in
			<a href={resolve(ROUTES.profilePrivacy)} class="text-secondary underline">
				Profile visibility
			</a>.
		</AlertDescription>
	</Alert>
{/snippet}

<!-- Your own public profile: the callout says it is not Home. -->
{#if mine && mine.toLowerCase() === params.code.toLowerCase()}
	<div class="mt-4">{@render ownCallout()}</div>
{/if}

<PlayerProfile
	code={params.code}
	{section}
	{stats}
	ratingsHref={resolve(ROUTES.playerInsights, { code: params.code })}
	loadingDelay={250}
	viewer={mine}
>
	<!-- Compare with you, on another player's profile only. -->
	{#snippet note(profile)}
		<CompareAction code={profile.code} viewer={mine} />
	{/snippet}
	{#snippet children(profile)}
		<PlayerMatches {feed} player={profile.code} name={profile.displayName} />
	{/snippet}
</PlayerProfile>
