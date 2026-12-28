<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE, failureAdvice } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Late, LateProblem } from '#lib/ui/late/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import type { FormatPick } from './format-pick.svelte.js';
	import type { GroupStandingView } from './group-standing-view.svelte.js';
	import { forgetPlayerName, hintPlayerName, playerNameHint } from './name-hint.js';
	import { ownPage } from './own-page.js';
	import type { PageOwner } from './page-owner.svelte.js';
	import PreviewNote from './preview-note.svelte';
	import { fetchPlayerProfile, fetchRatings } from './services.js';
	import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
	import { SectionLink } from '#lib/ui/section/index.js';
	import type { HeadToHeadView, PartnerStatsView } from './partner-stats.svelte.js';
	import {
		PlayerProfileView,
		combineSections,
		type PlayerProfileDeps
	} from './player-profile.svelte.js';
	import { divisionAndAgeText } from './profile-copy.js';
	import ProfileHeader from './profile-header.svelte';
	import RatingsCard from './ratings-card.svelte';
	import type PlayerDetail from './player-detail.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { PlayerProfile, ProfileSection, Rating } from './types.js';

	let {
		code,
		deps,
		section,
		stats,
		pick,
		partners,
		headToHead,
		detail: Detail,
		ratingsHref,
		pageName,
		own = false,
		history,
		note,
		codeRow,
		loadingDelay = 0,
		viewer = null,
		owner,
		statsAside,
		trail,
		lead,
		fixedPick = false,
		fixedHint,
		standing,
		ratingAction,
		ratingsFoot,
		children
	}: {
		/** The code in the address, as typed. The backend decides what it accepts. */
		code: string;
		/** The calls to make. The real services by default. */
		deps?: PlayerProfileDeps;
		/**
		 * A section another feature fills, such as the rating history and the match feed, shown in
		 * `history` and `children`. The page loads it with the ratings and waits for it, and Try
		 * again loads it again. The page already loads `stats`, `headToHead` and `partners`, so
		 * leave them out of it, or each is read twice.
		 */
		section?: ProfileSection;
		/**
		 * The player's stats: "Stats" on the Insights page (`detail`), Singles and Doubles only. On
		 * the profile they only say whether "Insights" has a played match to show. The page loads
		 * them with the ratings and the section and waits for them, so nothing shows and then
		 * vanishes, and the page's Try again loads them again. A 404 leaves them out.
		 */
		stats?: PlayerStatsView;
		/**
		 * The format picker's state, for the Insights page (`detail`) only: shown above the
		 * chart the page puts in `history`, and it drives Stats too (frontend#408). A profile has no
		 * picker: it shows a Singles tile and a Doubles tile.
		 */
		pick?: FormatPick;
		/**
		 * The player's partners, for the "You with them as partner" group of Your record on the
		 * compare page (`detail`), and the Insights page's "Partner stats" link. They have no section of their own there. Loaded with the stats as
		 * one more section, so the page waits for it and Try again loads it again. A 404 leaves it
		 * out.
		 */
		partners?: PartnerStatsView;
		/**
		 * Your record with the player, shown as "Your record" on the compare page (`detail`), after the picker
		 * (and after Stats where a page gives them), not on the profile or Insights, for the picked format. Loaded as one more section. Left out on your own profile and on a 404. Its partner group shows only
		 * with `partners`.
		 */
		headToHead?: HeadToHeadView;
		/**
		 * The Insights page (`/players/[code]/insights`) instead of the profile: the name as
		 * the title and nothing about who the player is, the picker, `history`, the full Stats,
		 * then `children`. The compare page (`/players/[code]/compare`) is the same with
		 * `headToHead`: the picker, then "Your record". No rating tile. The profile shows the tiles and an
		 * "Insights" link to this page instead. The page passes `PlayerDetail`, so the profile and
		 * Home don't download these parts (frontend#863).
		 */
		detail?: typeof PlayerDetail;
		/**
		 * The address of the player's Insights page. The profile's "Insights" link goes to it. With
		 * `stats`.
		 */
		ratingsHref?: string;
		/** On a detail page, the page's name above the player's name: "Insights", "Rating history". */
		pageName?: string;
		/**
		 * On the Insights page (`detail`), what shows right after the picker, given the
		 * profile: the rating history, whose chart the picker drives, and the highest rating.
		 * Stats comes after them.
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
		 * The signed-in player's own code, once the page knows it. On another player's profile with
		 * a picture, it shows "Report picture". Home and the Insights pages leave it out, and so does
		 * a page that doesn't know yet, so the button never shows on your own picture.
		 */
		viewer?: string | null;
		/**
		 * Whose page it is, on a route that can be the preview of your own profile. While it is not
		 * known, the page shows its loading state and reads nothing, and the page reads again when
		 * it changes. In the preview every read goes with `viewAs` and the note shows. Left out on
		 * Home and Compare, which are never a preview.
		 */
		owner?: Pick<
			PageOwner,
			'held' | 'preview' | 'yours' | 'viewAs' | 'errorCode' | 'errorKind' | 'retry'
		>;
		/** Your own page with no `owner`: Home. A failure then names the page, not a player. */
		own?: boolean;
		/** On the Insights page, a link next to the Stats title. */
		statsAside?: Snippet;
		/**
		 * The page's breadcrumb trail (frontend#618), above the header. It is given the profile, or
		 * null while the page loads or fails, so the trail holds its place and nothing jumps.
		 */
		trail?: Snippet<[PlayerProfile | null]>;
		/**
		 * What the page puts above the profile header, such as Home's Simple view note
		 * (frontend#764). Shown only with the profile, never while the page loads or fails.
		 */
		lead?: Snippet;
		/** A page with one format (Partners, Find even teams): the switcher shows the other one turned off. */
		fixedPick?: boolean;
		/** Why the other one is off. The picker's own words fit Partners. */
		fixedHint?: string;
		/**
		 * On the Insights page (`detail`), "Where you stand" right after the picker, for the picked
		 * format (frontend#366), given what loads your age group and division in it (frontend#1001).
		 * Only your own page as you see it asks for it: never another player's, the preview, the
		 * profile or Home. Insights passes false for those, since it reads the ratings before it knows
		 * whose page it is. Left out, the page reads no ratings.
		 */
		standing?: GroupStandingView | false;
		/** A control in each rating tile, given the rating: Share, on Home only (frontend#797). */
		ratingAction?: Snippet<[Rating]>;
		/** What goes under the rating tiles, given the ratings: the player card, on Home only. */
		ratingsFoot?: Snippet<[Rating[]]>;
		/**
		 * What shows last once the player is found, given the profile: below the ratings and
		 * the Insights link, or on the Insights page below Your record.
		 */
		children?: Snippet<[PlayerProfile]>;
	} = $props();

	// The stats, your record and the partners load as more sections, so the page waits for
	// them and Try again loads them.
	const view = untrack(() => {
		const sections = [section, stats, headToHead, partners].filter(
			(part): part is ProfileSection => !!part
		);
		const reads = deps ?? {
			fetchProfile: (code) => fetchPlayerProfile(code, { viewAs: owner?.viewAs }),
			fetchRatings: (code) => fetchRatings(code, { viewAs: owner?.viewAs })
		};
		// A detail page shows a rating only in "Where you stand", so the others read none
		// (frontend#864).
		const showsRating = !Detail || standing !== undefined;
		return new PlayerProfileView(
			showsRating ? reads : { ...reads, fetchRatings: async () => null },
			sections.length > 0 ? combineSections(...sections) : null
		);
	});

	const detail = $derived(!!Detail);

	// "Report picture" loads only where it shows, after the page (frontend#863).
	const canReport = $derived(
		!detail && !!view.profile?.picture && !!viewer && viewer !== view.profile.code
	);
	const report = new Late(() => import('./report-picture-dialog.svelte'));
	$effect(() => {
		if (canReport) untrack(() => void report.load());
	});

	const held = $derived(owner?.held ?? 'ready');
	const preview = $derived(owner?.preview ?? false);
	// The labels may say "your" only here: never in the preview, or before it is known whose page it is.
	const yours = $derived(owner?.yours ?? own);

	const status = $derived(held === 'failed' ? 'error' : held === 'ready' ? view.status : 'loading');
	const errorCode = $derived(held === 'failed' ? (owner?.errorCode ?? null) : view.errorCode);
	const errorKind = $derived(held === 'failed' ? (owner?.errorKind ?? null) : view.errorKind);
	// Until the name is here, your own page goes by its own name (`ownPage`), never "Player".
	const mine = $derived((owner?.yours ?? own) ? ownPage(pageName) : null);

	// The view holds one code's answer, as one viewer. `load` clears it at once, before the page is
	// drawn, so your own view never shows as the preview, or the preview as yours.
	let loading: Promise<boolean> | null = null;
	$effect(() => {
		const current = code;
		void preview;
		if (held !== 'ready') return;
		untrack(() => (loading = view.load(current)));
		return () => view.cancel();
	});

	// Only what the backend sent: a null city or region leaves no gap and no placeholder.
	// Gender and age the same way: whichever the backend sent, never a placeholder.
	const divisionAndAge = $derived(view.profile ? divisionAndAgeText(view.profile) : '');
	const place = $derived(
		[view.profile?.city, view.profile?.region].filter((part) => !!part).join(', ')
	);
	// Try again is gone while the page loads again, so put focus on the page's title once it
	// settles, whichever title shows, instead of letting it fall to the body.
	const TITLE_ID = 'player-title';
	async function retry() {
		// A retry that a later load replaced (the page moved to another player) moves no focus.
		const page = code;
		// Focus on the title says the name, so it is not announced as well.
		announcedFor = page;
		if (held === 'failed') {
			await owner?.retry();
			// The effect above loads the page once it is known whose it is.
			await tick();
			if (status === 'loading' && !(await loading)) return;
		} else if (!(await view.retry())) return;
		await tick();
		if (code !== page) return;
		document.getElementById(TITLE_ID)?.focus();
	}

	const titleFor = (name: string) => (detail ? `${pageName ?? 'Insights'} · ${name}` : name);
	// Another player's page, or your own as others see it: its title is the player's name.
	const named = $derived(!mine || preview);
	// The name a list or link had for this code, until the backend's answer (frontend#869).
	const hinted = $derived(playerNameHint(code));
	const title = $derived(
		status === 'ready' && view.profile
			? titleFor(view.profile.displayName)
			: status === 'loading' && named && hinted !== null
				? titleFor(hinted)
				: (mine?.title ?? 'Player')
	);
	const fullTitle = $derived(`${title} · OPEN Pickleball`);

	// SvelteKit announces the title as a page opens, and not again. When the name came after that,
	// as on a direct link, say the title once, politely (frontend#869).
	let announcement = $state('');
	let announcedFor: string | null = null;
	$effect(() => {
		const current = code;
		if (status === 'not-found') return untrack(() => forgetPlayerName(current));
		if (status !== 'ready' || !view.profile) return;
		const name = view.profile.displayName;
		const said = fullTitle;
		untrack(() => {
			hintPlayerName(current, name);
			if (!named || announcedFor === current) return;
			announcedFor = current;
			const heard = document.getElementById('svelte-announcer')?.textContent?.trim();
			announcement = heard === said ? '' : said;
		});
	});
	// The page is ready only once the ratings have settled, so a 404 hides the section from the
	// start. A failure and an empty list are shown.
	// "Insights" shows only when its page has something: a rating in some format, or a played match.
	const hasInsights = $derived(
		(view.ratings?.ratings.length ?? 0) > 0 ||
			!!stats?.stats?.formats.some((one) => one.matchesPlayed > 0)
	);
	const showRatings = $derived(view.ratingsFailed || view.ratings !== null);
</script>

<svelte:head>
	{#if status !== 'not-found'}
		<title>{fullTitle}</title>
	{/if}
</svelte:head>

{#snippet insightsLink()}
	<SectionLink href={ratingsHref ?? ''} icon={LightbulbIcon}>Insights</SectionLink>
{/snippet}

{#snippet previewNote()}
	{#if preview}
		<div class="mt-4"><PreviewNote compare={!detail} /></div>
	{/if}
{/snippet}

{#if status === 'not-found'}
	{@render previewNote()}
	<NotFound headingId={TITLE_ID} />
{:else if status === 'ready' && view.profile}
	{const profile = $derived(view.profile)}
	{@render trail?.(profile)}
	{@render previewNote()}
	{@render lead?.()}
	<ProfileHeader
		name={profile.displayName}
		titleId={TITLE_ID}
		{place}
		divisionAge={divisionAndAge}
		compact={detail}
		picture={profile.picture}
	/>
	{#if canReport}
		<!-- A new dialog for each player, so an answer for one never shows on another. -->
		{#key profile.code}
			<!-- Holds the button's height, so nothing moves when it comes. -->
			<div class="mt-4 min-h-10">
				{#if report.current}
					<report.current code={profile.code} name={profile.displayName} />
				{:else if report.failed}
					<LateProblem late={report} title="Report picture didn't load." />
				{/if}
			</div>
		{/key}
	{/if}
	{#if !detail}
		{@render note?.(profile)}
		{#if codeRow}
			{@render codeRow(profile)}
		{:else}
			<p class="mt-8 grid gap-1 border-t border-line pt-4">
				<span class="label">OPEN Code</span>
				<span class="open-code text-xl break-all text-secondary">{profile.code}</span>
			</p>
		{/if}
	{/if}
	{#if Detail}
		<Detail
			{profile}
			ratings={view.ratings}
			{yours}
			{pick}
			{fixedPick}
			{fixedHint}
			standing={standing ?? false}
			{history}
			{stats}
			{statsAside}
			{headToHead}
			{partners}
		/>
	{:else}
		{#if showRatings}
			<RatingsCard
				title="Current ratings"
				{yours}
				name={profile.displayName}
				ratings={view.ratings}
				loading={view.ratingsLoading}
				failure={view.ratingsFailure}
				engineVersion={deps?.engineVersion}
				action={ratingAction}
				foot={ratingsFoot}
				aside={stats?.status === 'ready' && ratingsHref && hasInsights ? insightsLink : undefined}
			/>
		{/if}
	{/if}
	{@render children?.(profile)}
{:else}
	{@render trail?.(null)}
	{@render previewNote()}
	<div class="pt-4">
		<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{mine?.title ?? 'Player'}</h1>
	</div>
	<div class="mt-8">
		{#if status === 'error'}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{mine?.what ?? 'This player'} didn't load.</AlertTitle>
				<AlertDescription>
					{failedOnHold(null, errorCode) ? AGREEMENTS_REQUIRED_MESSAGE : failureAdvice(errorKind)}
				</AlertDescription>
				<AlertAction>
					<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
				</AlertAction>
			</Alert>
		{:else}
			<!-- Below the note a full-height region would put the spinner behind the tab bar on a phone. -->
			<LoadingState
				label={`Loading ${mine ? mine.what.toLowerCase() : 'this player'}…`}
				variant="page"
				delay={loadingDelay}
				class={preview ? 'min-h-0' : undefined}
			/>
		{/if}
	</div>
{/if}

<!-- In the page from the start, so a screen reader hears what is put in it later. -->
<p class="sr-only" aria-live="polite" aria-atomic="true" data-testid="name-announcer">
	<!-- Never a name the page no longer shows, such as your own view's under the preview. -->
	{status === 'ready' && announcement === fullTitle ? announcement : ''}
</p>
