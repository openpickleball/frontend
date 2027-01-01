<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { MyClubs, YourClubs } from '#lib/features/clubs/index.js';
	import {
		PlayerMatchFeed,
		PlayerMatches,
		keepScroll,
		matchesAddress,
		listMyMatches
	} from '#lib/features/matches/index.js';
	import {
		CodeStrip,
		OwnCodeGate,
		PlayerProfile,
		PlayerStatsView,
		SharePlayerCard,
		ShareProfile,
		canShareCard,
		combineSections,
		loadShareRatingDialog,
		myCode
	} from '#lib/features/players/index.js';
	import {
		SimpleHomeProblem,
		SimpleViewNote,
		loadSimpleHome,
		simpleView
	} from '#lib/features/simple-view/index.js';
	import { Late } from '#lib/ui/late/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';

	// Home is the player's own profile: the same page as /players/[code], with
	// the code and its Copy button, links to the public view and the details form, and the recent
	// matches. The features that fill the profile are built here, as on the player page.
	const RECENT = 5;

	// Your own matches come from `GET me/matches`, which also says how each one moved your rating.
	const feed = new PlayerMatchFeed(async (_code, offset) => listMyMatches([], offset));
	// Your clubs come last, with no line at all when there are none. The page waits for them too, so
	// nothing moves.
	const clubs = new MyClubs();
	const section = combineSections(feed, clubs);
	const focusTitle = () => document.getElementById('player-title')?.focus();
	const stats = new PlayerStatsView();

	// The view is read once, when Home mounts (frontend#759). Turning Simple view off from Home
	// goes to Settings, so the standard Home never mounts here while the app leaves, and turning it
	// on always opens another page (`turnOn()` goes to the "Simple view is on" page). A remount,
	// such as the agreements notice's, reads it again.
	const simple = simpleView.active;

	// Only a player in Simple view needs its Home, so nobody else downloads it (frontend#993).
	const simpleHome = new Late(loadSimpleHome);
	// It failed once. `failed` goes back to false during each retry, and the message has to stay.
	let simpleMissed = $state(false);
	// A second failure reloads the page, but never the one the player went to meanwhile.
	let gone = false;
	onDestroy(() => (gone = true));
	const reload = () => {
		if (!gone) location.reload();
	};
	if (simple) void simpleHome.load().then((loaded) => (simpleMissed = !loaded));

	// Share loads after Home shows. Its place in the tile is held, so nothing moves. If it can't
	// load, the tile has no Share, and nothing the player pressed is lost.
	const share = new Late(loadShareRatingDialog);
	$effect(() => {
		if (simple || !canShareCard(myCode.birthYear, myCode.birthMonth)) return;
		untrack(() => void share.load());
	});

	// Back on Home, the page returns to where the player left it once it has its full height.
	// Each view keeps its own position under its own id, and an entry the other view left holds
	// none, so that view opens at the top. Simple Home is ready once its ratings, its clubs and the
	// Needs you list have come (`ready`), the standard Home once its recent matches and your clubs,
	// its last parts, have rendered. Neither signal turns true in the other view, so each id moves
	// only its own view.
	// Simple Home's is registered first, so the standard Home's stays the last registration.
	let simpleReady = $state(false);
	keepScroll(
		'simple-home',
		() => simpleReady,
		() => simple
	);
	let rendered = $state(false);
	keepScroll(
		'home',
		() => rendered,
		() => !simple
	);
</script>

<svelte:head>
	<title>OPEN Pickleball</title>
	<meta name="description" content="Record and confirm your pickleball matches, always free." />
</svelte:head>

<!-- In Simple view, Home is Simple Home (frontend#759), at the same address. -->
{#if simple}
	{#if simpleHome.current}
		<simpleHome.current bind:ready={simpleReady} />
	{:else if simpleMissed}
		<SimpleHomeProblem retry={() => simpleHome.retry(reload)} />
	{:else}
		<LoadingState label="Loading your Home…" variant="page" />
	{/if}
{:else}
	<OwnCodeGate
		fallbackClass="mt-8"
		loading="Loading your profile…"
		signedOut="Sign in to see your profile."
		what="your profile"
	>
		{#snippet children(mine)}
			<PlayerProfile
				code={mine}
				own
				{section}
				{stats}
				ratingsHref={resolve(ROUTES.playerInsights, { code: mine })}
				loadingDelay={250}
			>
				{#snippet lead()}
					<!-- The note that offers Simple view (frontend#764), on your own Home only. -->
					<SimpleViewNote class="mt-4" />
				{/snippet}
				{#snippet ratingAction(rating)}
					<!-- Your own Home only, at 18 and over. Never on another player's page or the preview. -->
					{#if canShareCard(myCode.birthYear, myCode.birthMonth)}
						<div class="size-11">
							{#if share.current}
								<share.current {rating} name={myCode.displayName} />
							{/if}
						</div>
					{/if}
				{/snippet}
				{#snippet ratingsFoot(ratings)}
					<!-- By the same rule as Share on a tile. -->
					{#if canShareCard(myCode.birthYear, myCode.birthMonth)}
						<div>
							<SharePlayerCard
								{ratings}
								code={mine}
								name={myCode.displayName}
								city={myCode.city}
								region={myCode.region}
								picture={myCode.picture?.large ?? null}
							/>
						</div>
					{/if}
				{/snippet}
				{#snippet codeRow()}
					<!-- A container, so Share profile keeps its shape when large text wraps its label. -->
					<div class="@container mt-4">
						<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
							<CodeStrip code={mine} class="" />
							<ShareProfile code={mine} />
						</div>
					</div>
				{/snippet}
				{#snippet children(profile)}
					<div
						{@attach () => {
							rendered = true;
							return () => (rendered = false);
						}}
					>
						<PlayerMatches
							{feed}
							player={profile.code}
							name={profile.displayName}
							cap={RECENT}
							allHref={matchesAddress(myCode.code)}
							linkRows
							followed={clubs.shown}
						/>
						<YourClubs {clubs} onnone={focusTitle} />
					</div>
				{/snippet}
			</PlayerProfile>
		{/snippet}
	</OwnCodeGate>
{/if}
