<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { AGREEMENTS_REQUIRED_MESSAGE, failureAdvice, loadFailedText } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import {
		FORMAT_LABELS,
		LEVEL_MEANINGS,
		MAIN_FORMATS,
		PlayerProfileView,
		fetchPlayerProfile,
		fetchRatings,
		forgetPlayerName,
		formatRating,
		playerNameHint,
		type PlayerProfileDeps,
		type pageOwner
	} from '#lib/features/players/index.js';
	import { DEMONSTRATION_LABEL, DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { SimpleButton, SimpleError, SimpleNotice, SimplePage } from '#lib/ui/simple/index.js';
	import UseStandardView from './use-standard-view.svelte';

	type PageOwner = ReturnType<typeof pageOwner>;

	let {
		code,
		owner,
		deps
	}: {
		/** The code in the address, as typed. The backend decides what it accepts. */
		code: string;
		/** Whose page it is (the route's `pageOwner`): your own code is the preview. */
		owner: Pick<
			PageOwner,
			'held' | 'preview' | 'viewer' | 'viewAs' | 'errorCode' | 'errorKind' | 'retry'
		>;
		/** The reads. The real ones, with the owner's `viewAs`, unless a test gives its own. */
		deps?: PlayerProfileDeps;
	} = $props();

	// The profile and the ratings, read at once, with no other section.
	const view = untrack(
		() =>
			new PlayerProfileView(
				deps ?? {
					fetchProfile: (one) => fetchPlayerProfile(one, { viewAs: owner.viewAs }),
					fetchRatings: (one) => fetchRatings(one, { viewAs: owner.viewAs })
				}
			)
	);

	// Nothing is read until it is known whose page it is, and the page never guesses.
	const held = $derived(owner.held);
	const status = $derived(held === 'failed' ? 'error' : held === 'ready' ? view.status : 'loading');
	const errorCode = $derived(held === 'failed' ? owner.errorCode : view.errorCode);
	const errorKind = $derived(held === 'failed' ? owner.errorKind : view.errorKind);

	$effect(() => {
		const current = code;
		void owner.preview;
		if (held !== 'ready') return;
		untrack(() => void view.load(current));
		return () => view.cancel();
	});

	function retry() {
		if (held === 'failed') void owner.retry();
		else void view.retry();
	}

	const name = $derived(view.profile?.displayName ?? '');
	// The name a list had for this code, for the title while the page loads (frontend#869). Once
	// loaded, focus on the h1 says the name, so nothing else announces it.
	const hinted = $derived(playerNameHint(code));
	const title = $derived(
		status === 'ready' && name ? name : status === 'loading' && hinted ? hinted : 'Player'
	);
	$effect(() => {
		if (status === 'not-found') forgetPlayerName(code);
	});
	// Only what the backend sent: a hidden city or region leaves no gap and no placeholder.
	const place = $derived(
		[view.profile?.city, view.profile?.region].filter((part) => !!part).join(', ')
	);
	const sent = $derived(view.ratings?.ratings ?? []);
	const doubles = $derived(sent.find((one) => one.format === 'doubles') ?? null);
	const singles = $derived(sent.find((one) => one.format === 'singles') ?? null);
	// One Demonstration notice, on the same terms as Simple Home.
	const demonstration = $derived(
		view.ratings !== null &&
			(view.ratings.demonstration ||
				sent.some((one) => MAIN_FORMATS.includes(one.format) && one.demonstration)) &&
			(doubles !== null || singles !== null)
	);
	// The not-found h1 takes focus when it shows, as a Simple page's h1 does (`SimplePage`,
	// frontend#764): not when something already has focus.
	const NOT_FOUND_ID = 'simple-player-not-found';
	$effect(() => {
		if (status !== 'not-found') return;
		const focused = document.activeElement;
		if (!focused || focused === document.body) document.getElementById(NOT_FOUND_ID)?.focus();
	});
</script>

<svelte:head>
	{#if status !== 'not-found'}
		<title>{title} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#snippet rating(format: 'doubles' | 'singles')}
	{const one = $derived(format === 'doubles' ? doubles : singles)}
	{#if one}
		<div class="grid gap-2">
			<p class="font-semibold">{FORMAT_LABELS[format]} rating</p>
			<p class="text-5xl font-semibold tracking-tight text-secondary tabular-nums">
				{formatRating(one.value)}
			</p>
			<ReliabilityMeter level={one.reliabilityLevel} strong class="text-simple text-secondary" />
			<p class="text-muted">{LEVEL_MEANINGS[one.reliabilityLevel]}</p>
		</div>
	{:else}
		<p>{name} has no {FORMAT_LABELS[format].toLowerCase()} rating yet.</p>
	{/if}
{/snippet}

<!-- A player's page in Simple view (frontend#762): the name, the place and the current ratings. -->
{#if status === 'not-found'}
	<NotFound homeLink={false} headingId={NOT_FOUND_ID} />
{:else if status === 'ready' && view.profile}
	<SimplePage title={name}>
		{#if place}<p class="text-muted">{place}</p>{/if}
		{#if owner.preview}
			<SimpleNotice title="This is your profile as other players see it." />
		{/if}

		<div class="grid gap-8">
			{#if view.ratingsFailed}
				<SimpleError text={loadFailedText(view.ratingsFailure, 'these ratings')} />
				<SimpleButton onclick={retry}>Try again</SimpleButton>
			{:else if view.ratings === null}
				<p>Ratings for {name} are not shown.</p>
			{:else if sent.length === 0}
				<p>{name} doesn't have a rating yet. Ratings come from matches that count.</p>
			{:else}
				{#if demonstration}
					<SimpleNotice title={DEMONSTRATION_LABEL}><p>{DEMONSTRATION_TEXT}</p></SimpleNotice>
				{/if}
				{@render rating('doubles')}
				{#if singles}{@render rating('singles')}{/if}
			{/if}
		</div>

		<div class="grid gap-4 border-t border-line pt-8">
			<!-- Compare is for a player, on another player's page, as the standard page offers it. -->
			{#if owner.viewer !== null && !owner.preview}
				<p>To compare your record with {name}, use the standard view.</p>
			{/if}
			<UseStandardView />
		</div>

		<SimpleButton variant="filled" icon={SearchIcon} href={resolve(ROUTES.players)}>
			Find another player
		</SimpleButton>
	</SimplePage>
{:else if status === 'error'}
	<SimplePage title="Player">
		<SimpleError
			role="alert"
			text={failedOnHold(null, errorCode)
				? AGREEMENTS_REQUIRED_MESSAGE
				: `This player didn't load. ${failureAdvice(errorKind)}`}
		/>
		<SimpleButton variant="filled" onclick={retry}>Try again</SimpleButton>
	</SimplePage>
{:else}
	<LoadingState label="Loading this player…" variant="page" />
{/if}
