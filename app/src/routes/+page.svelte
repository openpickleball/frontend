<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		PlayerMatchFeed,
		PlayerMatches,
		keepScroll,
		listMyMatches
	} from '#lib/features/matches/index.js';
	import {
		CodeStrip,
		FormatPick,
		OwnCodeGate,
		PartnerStatsView,
		PlayerProfile,
		PlayerRatingHistory,
		PlayerStatsView,
		RatingHistorySeries,
		combineSections
	} from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';

	// Home is the player's own profile: the same page as /players/[code], without Head-to-head, with
	// the code and its Copy button, links to the public view and the details form, and the recent
	// matches. The features that fill the profile are built here, as on the player page.
	const RECENT = 5;

	const series = new RatingHistorySeries();
	// Your own matches come from `GET me/matches`, which also says how each one moved your rating.
	const feed = new PlayerMatchFeed(async (_code, offset) => listMyMatches([], offset));
	const section = combineSections(series, feed);
	const stats = new PlayerStatsView();
	const pick = new FormatPick({ breakdown: false });
	const partners = new PartnerStatsView();

	// Back on Home, the page returns to where the player left it once the whole profile has
	// rendered and has its full height. The Record a match link is its last part.
	let rendered = $state(false);
	keepScroll('home', () => rendered);
</script>

<svelte:head>
	<title>OPEN Pickleball</title>
	<meta name="description" content="Record and confirm your pickleball matches, always free." />
</svelte:head>

<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your profile…"
	signedOut="Sign in to see your profile."
	errorText="We can't reach the server, so we can't load your profile. Check your connection and try again."
>
	{#snippet children(mine)}
		<PlayerProfile code={mine} {section} {stats} {pick} {partners} loadingDelay={250}>
			{#snippet note()}
				<div class="mt-4 flex flex-wrap items-center gap-x-6">
					<Button variant="link" href={resolve(ROUTES.player, { code: mine })} class="-ml-1">
						See your public profile
						<ArrowRightIcon aria-hidden="true" />
					</Button>
					<Button variant="link" href={resolve(ROUTES.profileDetails)}>Edit details</Button>
				</div>
			{/snippet}
			{#snippet codeRow()}
				<CodeStrip code={mine} />
			{/snippet}
			{#snippet history(profile)}
				<PlayerRatingHistory {series} player={profile.code} {mine} format={pick.format} {aside} />
			{/snippet}
			{#snippet children(profile)}
				<PlayerMatches
					{feed}
					player={profile.code}
					name={profile.displayName}
					cap={RECENT}
					allHref={resolve(ROUTES.matches)}
					linkRows
				/>
				<!-- A quiet link, not a button: most matches come from leagues and events. -->
				<div
					class="mt-8"
					{@attach () => {
						rendered = true;
						return () => (rendered = false);
					}}
				>
					<Button variant="link" href={resolve(ROUTES.record)} class="-ml-1">Record a match</Button>
				</div>
			{/snippet}
		</PlayerProfile>
	{/snippet}
</OwnCodeGate>

<!-- Beside the Rating history title, on Home only: every change, in the picked format. -->
{#snippet aside()}
	<Button variant="link" href={`${resolve(ROUTES.ratingHistory)}${pick.query}`}>
		Every change
		<ArrowRightIcon aria-hidden="true" />
	</Button>
{/snippet}
