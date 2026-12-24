<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import CircleHelpIcon from '@lucide/svelte/icons/circle-help';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { resolve } from '$app/paths';
	import { loadFailedText } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { needsYou, type NeedsYouView } from '#lib/features/matches/index.js';
	import {
		FORMAT_LABELS,
		LEVEL_MEANINGS,
		MAIN_FORMATS,
		MyRatings,
		OwnCodeGate,
		formatRating,
		gateErrorText,
		myCode
	} from '#lib/features/players/index.js';
	import { hasKeptDraft } from '#lib/features/record-match/index.js';
	import {
		DEMONSTRATION_LABEL,
		OWN_DEMONSTRATION_TEXT
	} from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { SimpleButton, SimpleError, SimpleNotice, SimplePage } from '#lib/ui/simple/index.js';
	import { greeting, waitingText } from './simple-home.js';
	import UseStandardView from './use-standard-view.svelte';

	let {
		ratings = new MyRatings(),
		waiting = needsYou,
		keptDraft = hasKeptDraft,
		ready = $bindable(false)
	}: {
		/** The player's current ratings. The app's own read unless a test gives its own. */
		ratings?: MyRatings;
		/** The Needs you list the bell reads, so the count agrees with it. */
		waiting?: Pick<NeedsYouView, 'status' | 'count' | 'matches'>;
		/** Whether the record form keeps a draft for the player's code. */
		keptDraft?: (own: string) => boolean;
		/**
		 * True once the page has its full height: the code is known, the ratings read has settled
		 * and the Needs you list is read or failed. Home scrolls back to a kept position only then.
		 */
		ready?: boolean;
	} = $props();

	// The ratings follow the player's code once it is known, and are dropped with it.
	$effect(() => {
		const code = myCode.status === 'ready' ? myCode.code : null;
		void ratings.load(code);
		return () => ratings.cancel();
	});

	// After the load above, so a code that just arrived counts as loading, not as settled.
	$effect(() => {
		ready = myCode.status === 'ready' && !ratings.loading && waiting.status !== 'loading';
	});

	const sent = $derived(ratings.ratings?.ratings ?? []);
	const doubles = $derived(sent.find((one) => one.format === 'doubles') ?? null);
	const singles = $derived(sent.find((one) => one.format === 'singles') ?? null);
	// One Demonstration notice, as the ratings card has one badge, and only over a rating.
	const demonstration = $derived(
		ratings.ratings !== null &&
			(ratings.ratings.demonstration ||
				sent.some((one) => MAIN_FORMATS.includes(one.format) && one.demonstration)) &&
			(doubles !== null || singles !== null)
	);

	// The notice shows once the list is read and holds a match, oldest first, and not after a
	// failed read. A read again sets the list back to loading (`NeedsYouView`): the notice keeps
	// the last read's match through it, so it is not taken out of the status region and read out
	// again (frontend#764), but only while the list still holds a match. Before the first read
	// lands there is nothing to keep.
	let lastRead: { code: string } | null = null;
	const oldest = $derived.by(() => {
		if (waiting.status === 'ready')
			lastRead = waiting.count > 0 ? (waiting.matches[0] ?? null) : null;
		// A read again keeps its matches while it loads. A `reset()` (a sign out or an account
		// change) empties them, and then nothing is kept: the match may be another account's.
		else if (waiting.status === 'error' || waiting.count === 0) lastRead = null;
		return lastRead;
	});

	// The gate's other states show its standard content, and the Simple layout has no nav or
	// account menu, so the way back follows it. Not while the code loads, and not where the page
	// has its own: the error, and wherever the gate shows the page (ready, or details to confirm
	// with none kept and the code known, which the gate treats as ready).
	const ownWayOut = $derived(
		myCode.status === 'ready' ||
			(myCode.status === 'confirm-details' && !myCode.signupDetails && myCode.code !== null)
	);
	const wayOut = $derived(!['idle', 'loading', 'error'].includes(myCode.status) && !ownWayOut);
</script>

{#snippet rating(format: 'doubles' | 'singles')}
	{const one = $derived(format === 'doubles' ? doubles : singles)}
	{#if one}
		<div class="grid gap-2">
			<p class="font-semibold">Your {FORMAT_LABELS[format].toLowerCase()} rating</p>
			<p class="text-5xl font-semibold tracking-tight text-secondary tabular-nums">
				{formatRating(one.value)}
			</p>
			<ReliabilityMeter level={one.reliabilityLevel} strong class="text-simple text-secondary" />
			<p class="text-muted">{LEVEL_MEANINGS[one.reliabilityLevel]}</p>
		</div>
	{:else}
		<p>You have no {FORMAT_LABELS[format].toLowerCase()} rating yet.</p>
	{/if}
{/snippet}

<!-- Simple Home (frontend#759): the greeting, a waiting match, the ratings, then the tasks. -->
<OwnCodeGate
	fallbackClass="mt-8"
	loading="Loading your Home…"
	signedOut="Sign in to see your Home."
>
	{#snippet error(retry, kind)}
		<SimplePage title="Hello">
			<SimpleError role="alert" text={gateErrorText(kind, 'your Home')} />
			<SimpleButton variant="filled" onclick={retry}>Try again</SimpleButton>
			<UseStandardView />
		</SimplePage>
	{/snippet}
	{#snippet children(mine)}
		<SimplePage title={greeting(myCode.firstName, myCode.displayName)}>
			<!-- The notice can arrive after the h1 took focus (frontend#764), so it shows inside a status
				region that is here from the start and is read out when the notice is added. Out of the
				flow while empty, so it adds no gap. -->
			<div role="status" class="empty:absolute">
				{#if oldest}
					<SimpleNotice title={waitingText(waiting.count)}>
						<SimpleButton
							variant="filled"
							icon={CheckIcon}
							href={resolve('/matches/[code]', { code: oldest.code })}
						>
							Check the score
						</SimpleButton>
					</SimpleNotice>
				{/if}
			</div>

			<div class="grid gap-8">
				{#if ratings.loading}
					<LoadingState label="Loading your ratings…" />
				{:else if ratings.failed}
					<p>{loadFailedText(ratings.failure, 'your ratings')}</p>
				{:else if sent.length === 0}
					<p>You don't have a rating yet. Ratings come from your matches that count.</p>
				{:else}
					{#if demonstration}
						<SimpleNotice title={DEMONSTRATION_LABEL}><p>{OWN_DEMONSTRATION_TEXT}</p></SimpleNotice>
					{/if}
					{@render rating('doubles')}
					{#if singles}{@render rating('singles')}{/if}
				{/if}
			</div>

			<div class="grid gap-4">
				<SimpleButton
					variant={oldest ? 'outline' : 'filled'}
					icon={PlusIcon}
					href={resolve(ROUTES.record)}
				>
					{keptDraft(mine) ? 'Finish the match you started' : 'Record a match'}
				</SimpleButton>
				<SimpleButton icon={SearchIcon} href={resolve(ROUTES.players)}>Find a player</SimpleButton>
				<SimpleButton icon={CircleHelpIcon} href={resolve(ROUTES.help)}>Get help</SimpleButton>
			</div>

			<div class="grid gap-4 border-t border-line pt-8">
				<p>Sharing your profile, insights, charts and organizer tools are in the standard view.</p>
				<UseStandardView />
			</div>
		</SimplePage>
	{/snippet}
</OwnCodeGate>
{#if wayOut}
	<div class="mt-12"><UseStandardView /></div>
{/if}
