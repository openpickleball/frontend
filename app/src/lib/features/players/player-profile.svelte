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
	import QuickStats from './quick-stats.svelte';
	import RecordLine from './record-line.svelte';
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
	import type { PlayerProfile, ProfileSection, RatingFormat } from './types.js';

	let {
		code,
		deps,
		section,
		stats,
		pick,
		partners,
		headToHead,
		detail = false,
		ratingsHref,
		pageName,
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
		 * The player's stats: the record at the foot of each rating tile, and on the Insights page
		 * (`detail`) "Stats", Singles and Doubles only. The page loads them with the ratings and the
		 * section and waits for them, so nothing shows and then vanishes, and the page's Try again
		 * loads them again. A 404 leaves them out.
		 */
		stats?: PlayerStatsView;
		/**
		 * The format picker's state, for the Insights page (`detail`) only: shown above the
		 * chart the page puts in `history`, and it drives Stats too (frontend#408). A profile has no
		 * picker: it shows a Singles tile and a Doubles tile.
		 */
		pick?: FormatPick;
		/**
		 * The player's partners, for the "You with them as partner" group of Head-to-head on the
		 * Insights page (`detail`). They have no section of their own there. Loaded with the stats as
		 * one more section, so the page waits for it and Try again loads it again. A 404 leaves it
		 * out.
		 */
		partners?: PartnerStatsView;
		/**
		 * Your record with the player, shown as "Head-to-head" after Stats on the Insights
		 * page (`detail`), not on the profile, for the picked format. Loaded as one more section. Left out on your own profile and on a 404. Its partner group shows only
		 * with `partners`.
		 */
		headToHead?: HeadToHeadView;
		/**
		 * The Insights page (`/players/[code]/insights`) instead of the profile: the name as
		 * the title and nothing about who the player is, the picker, `history`, the full Stats and
		 * Head-to-head, then `children`. No rating tile. The profile shows the record on each tile
		 * and an "Insights" link to this page instead.
		 */
		detail?: boolean;
		/**
		 * The address of the player's Insights page. The profile's "Insights" link goes to it. With
		 * `stats`.
		 */
		ratingsHref?: string;
		/** On a detail page, the page's name above the player's name: "Insights", "Every change". */
		pageName?: string;
		/**
		 * On the Insights page (`detail`), what shows right after the picker, given the
		 * profile: the rating history, whose chart the picker drives. Stats and Head-to-head come
		 * after it.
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
		 * the Insights link, or on the Insights page below Head-to-head.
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
		view.status === 'ready' && view.profile
			? detail
				? `${pageName ?? 'Insights'} · ${view.profile.displayName}`
				: view.profile.displayName
			: 'Player'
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

{#snippet record(format: RatingFormat)}
	{#if stats && (format === 'singles' || format === 'doubles')}
		<RecordLine view={stats} {format} />
	{/if}
{/snippet}

{#if view.status === 'not-found'}
	<NotFound headingId={TITLE_ID} />
{:else if view.status === 'ready' && view.profile}
	{@const profile = view.profile}
	{#if detail}
		<div class="grid gap-1 pt-4">
			<p class="label">{pageName ?? 'Insights'}</p>
			<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{profile.displayName}</h1>
		</div>
	{:else}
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
	{/if}
	{#if detail && pick && (showRatings || (stats && stats.status !== 'hidden'))}
		<FormatPicker {pick} />
	{/if}
	{#if detail}
		{@render history?.(profile)}
		{#if stats}
			<!-- Singles and Doubles only, and reliability shows once, on the tile on the profile
			     (maintainer rules, 2026-11-29). -->
			<FormatStats
				view={stats}
				name={profile.displayName}
				breakdown={false}
				reliability={false}
				format={pick?.format}
			/>
		{/if}
		{#if headToHead}
			<HeadToHead view={headToHead} {partners} name={profile.displayName} format={pick?.format} />
		{/if}
	{:else}
		{#if showRatings}
			<RatingsCard
				title="Current ratings"
				prominent
				name={profile.displayName}
				ratings={view.ratings}
				loading={view.ratingsLoading}
				failed={view.ratingsFailed}
				breakdown={false}
				under={stats?.status === 'ready' ? record : undefined}
				hasRecord={(format) => !!stats?.stats?.formats.some((one) => one.format === format)}
			/>
		{/if}
		{#if stats && ratingsHref}
			<QuickStats view={stats} href={ratingsHref} />
		{/if}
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
