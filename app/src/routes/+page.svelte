<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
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
		combineSections,
		myCode
	} from '#lib/features/players/index.js';
	import { SimpleHome, simpleView } from '#lib/features/simple-view/index.js';

	// Home is the player's own profile: the same page as /players/[code], with
	// the code and its Copy button, links to the public view and the details form, and the recent
	// matches. The features that fill the profile are built here, as on the player page.
	const RECENT = 5;

	// Your own matches come from `GET me/matches`, which also says how each one moved your rating.
	const feed = new PlayerMatchFeed(async (_code, offset) => listMyMatches([], offset));
	const section = combineSections(feed);
	const stats = new PlayerStatsView();

	// The view is read once, when Home mounts (frontend#759). Turning Simple view off from Home
	// goes to Settings, so the standard Home never mounts here while the app leaves, and turning it
	// on always opens another page (`turnOn()` goes to the "Simple view is on" page). A remount,
	// such as the agreements notice's, reads it again.
	const simple = simpleView.active;

	// Back on Home, the page returns to where the player left it once the whole profile has
	// rendered and has its full height. The recent matches are its last part. Only the standard
	// Home keeps a position. Simple Home keeps none of its own and leaves the browser's restore
	// alone: `rendered` never turns true there, so nothing scrolls. The standard Home opens at the
	// top for an entry Simple Home captured.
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
	<SimpleHome />
{:else}
	<OwnCodeGate
		fallbackClass="mt-8"
		loading="Loading your profile…"
		signedOut="Sign in to see your profile."
		errorText="We can't reach the server, so we can't load your profile. Check your connection and try again."
	>
		{#snippet children(mine)}
			<PlayerProfile
				code={mine}
				{section}
				{stats}
				ratingsHref={resolve(ROUTES.playerInsights, { code: mine })}
				loadingDelay={250}
			>
				{#snippet codeRow()}
					<CodeStrip code={mine} />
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
						/>
					</div>
				{/snippet}
			</PlayerProfile>
		{/snippet}
	</OwnCodeGate>
{/if}
