<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Avatar, AvatarFallback } from '#lib/ui/avatar/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import type { FormatPick } from './format-pick.svelte.js';
	import FormatPicker from './format-picker.svelte';
	import FormatStats from './format-stats.svelte';
	import HeadToHead from './head-to-head.svelte';
	import PartnerRecords from './partner-records.svelte';
	import type { HeadToHeadView, PartnerStatsView } from './partner-stats.svelte.js';
	import {
		PlayerProfileView,
		combineSections,
		initials,
		type PlayerProfileDeps
	} from './player-profile.svelte.js';
	import { divisionAndAgeText } from './profile-copy.js';
	import RatingsCard from './ratings-card.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { PlayerProfile, ProfileSection } from './types.js';

	let {
		code,
		deps,
		section,
		stats,
		pick,
		partners,
		headToHead,
		history,
		note,
		codeRow,
		loadingDelay = 0,
		children
	}: {
		/** The code in the address, as typed. The backend decides what it accepts. */
		code: string;
		/** The calls to make. The real services by default. */
		deps?: PlayerProfileDeps;
		/**
		 * A section another feature fills, such as the rating history and the match feed, shown in
		 * `history` and `children`. The page loads it with the ratings and waits for it, and Try
		 * again loads it again.
		 */
		section?: ProfileSection;
		/**
		 * The player's stats, shown as "Stats" below the ratings: Singles and Doubles only. The page
		 * loads them with the ratings and the section and waits for them, so the section never shows
		 * and then vanishes, and the page's Try again loads them again. A 404 leaves it out.
		 */
		stats?: PlayerStatsView;
		/**
		 * The format picker's state, row one only (Singles or Doubles), shown above the ratings. It
		 * drives the tile, Stats and the chart the page shows in `history` (frontend#408).
		 */
		pick?: FormatPick;
		/**
		 * The player's partners, shown as "Partners" after the head-to-head. Loaded with the stats as
		 * one more section, so the page waits for it and Try again loads it again. A 404 leaves it
		 * out.
		 */
		partners?: PartnerStatsView;
		/**
		 * Your record with the player, shown as "Head-to-head" after Stats and `history`. Loaded as
		 * one more section. Left out on your own profile and on a 404. Its partner group shows only
		 * with `partners`.
		 */
		headToHead?: HeadToHeadView;
		/**
		 * What shows right after Stats once the player is found, given the profile, such as the
		 * rating history, whose chart the picker drives. Head-to-head and Partners come after it, so
		 * the parts the picker drives stay together.
		 */
		history?: Snippet<[PlayerProfile]>;
		/** What shows right under the name and place, once the player is found. */
		note?: Snippet<[PlayerProfile]>;
		/**
		 * Replaces the OPEN code line, for an owner's version of it, such as the code with Copy. It
		 * brings its own line above and space above, like the one it replaces.
		 */
		codeRow?: Snippet<[PlayerProfile]>;
		/**
		 * Milliseconds to wait before the loading skeleton shows, so a fast load goes straight to the
		 * profile. Screen readers hear the loading status at once.
		 */
		loadingDelay?: number;
		/**
		 * What shows last once the player is found, given the profile: below the ratings and
		 * whichever of Stats, `history`, Head-to-head and Partners are given.
		 */
		children?: Snippet<[PlayerProfile]>;
	} = $props();

	// The stats, the head-to-head and the partners load as more sections, so the page waits for
	// them and Try again loads them.
	const view = untrack(() => {
		const sections = [section, stats, headToHead, partners].filter(
			(part): part is ProfileSection => !!part
		);
		return new PlayerProfileView(deps, sections.length > 0 ? combineSections(...sections) : null);
	});

	$effect(() => {
		const current = code;
		untrack(() => void view.load(current));
		return () => view.cancel();
	});

	// Only what the backend sent: a null city or region leaves no gap and no placeholder.
	// Gender division and age group the same way: whichever the backend sent, never a placeholder.
	const divisionAndAge = $derived(view.profile ? divisionAndAgeText(view.profile) : '');
	const place = $derived(
		[view.profile?.city, view.profile?.region].filter((part) => !!part).join(', ')
	);
	// Try again is gone while the page loads again, so put focus on the page's title once it
	// settles, whichever title shows, instead of letting it fall to the body.
	const TITLE_ID = 'player-title';
	async function retry() {
		// A retry that a later load replaced (the page moved to another player) moves no focus.
		if (!(await view.retry())) return;
		await tick();
		document.getElementById(TITLE_ID)?.focus();
	}

	const title = $derived(
		view.status === 'ready' && view.profile ? view.profile.displayName : 'Player'
	);
	// The page is ready only once the ratings have settled, so a 404 hides the section from the
	// start. A failure and an empty list are shown.
	const showRatings = $derived(view.ratingsFailed || view.ratings !== null);
</script>

<svelte:head>
	{#if view.status !== 'not-found'}
		<title>{title} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if view.status === 'not-found'}
	<NotFound headingId={TITLE_ID} />
{:else if view.status === 'ready' && view.profile}
	{@const profile = view.profile}
	<div class="flex items-center gap-4 pt-4">
		<!-- The name is right next to it, so the initials say nothing more to a screen reader. -->
		<Avatar class="size-16" aria-hidden="true">
			<AvatarFallback class="text-xl">{initials(profile.displayName)}</AvatarFallback>
		</Avatar>
		<div class="grid min-w-0 gap-1">
			<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{profile.displayName}</h1>
			{#if place}
				<p class="text-muted wrap-anywhere" data-testid="player-place">{place}</p>
			{/if}
			{#if divisionAndAge}
				<p class="text-muted wrap-anywhere" data-testid="player-division-age">{divisionAndAge}</p>
			{/if}
		</div>
	</div>
	{@render note?.(profile)}
	{#if codeRow}
		{@render codeRow(profile)}
	{:else}
		<p class="mt-8 grid gap-1 border-t border-line pt-4">
			<span class="label">OPEN code</span>
			<span class="open-code text-xl break-all text-secondary">{profile.code}</span>
		</p>
	{/if}
	{#if pick && (showRatings || (stats && stats.status !== 'hidden'))}
		<FormatPicker {pick} />
	{/if}
	{#if showRatings}
		<RatingsCard
			title={pick ? 'Current rating' : 'Current ratings'}
			format={pick?.format}
			prominent
			name={profile.displayName}
			ratings={view.ratings}
			loading={view.ratingsLoading}
			failed={view.ratingsFailed}
			breakdown={false}
		/>
	{/if}
	{#if stats}
		<!-- Singles and Doubles only, and reliability shows once, on the tiles above (maintainer
		     rules, 2026-11-29). -->
		<FormatStats
			view={stats}
			name={profile.displayName}
			breakdown={false}
			reliability={false}
			format={pick?.format}
		/>
	{/if}
	{@render history?.(profile)}
	{#if headToHead}
		<HeadToHead view={headToHead} {partners} name={profile.displayName} />
	{/if}
	{#if partners}
		<PartnerRecords view={partners} name={profile.displayName} />
	{/if}
	{@render children?.(profile)}
{:else}
	<div class="pt-4">
		<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">Player</h1>
	</div>
	<div class="mt-8">
		{#if view.status === 'error'}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>This player didn't load.</AlertTitle>
				<AlertDescription>
					{failedOnHold(null, view.errorCode)
						? AGREEMENTS_REQUIRED_MESSAGE
						: 'Wait a moment, then try again.'}
				</AlertDescription>
				<AlertAction>
					<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
				</AlertAction>
			</Alert>
		{:else}
			<LoadingState label="Loading this player…" variant="detail" delay={loadingDelay} />
		{/if}
	</div>
{/if}
