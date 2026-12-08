<script lang="ts">
	import type { Snippet } from 'svelte';
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { CardContent } from '#lib/ui/card/index.js';
	import { InfoPopover, type InfoTerm } from '#lib/ui/info-popover/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		BREAKDOWN_FORMATS,
		FORMAT_LABELS,
		MAIN_FORMATS,
		RATING_TERMS,
		formatLastPlayed,
		formatMatchesPlayed,
		formatRating,
		formatReliability
	} from './ratings.js';
	import type { PlayerRatings, Rating, RatingFormat } from './types.js';

	let {
		ratings = null,
		loading = false,
		failed = false,
		title = 'Ratings',
		prominent = false,
		name,
		breakdown = true,
		under,
		hasRecord,
		aside
	}: {
		/** What the backend sent, or `null` when it had none to show (a 404). */
		ratings?: PlayerRatings | null;
		loading?: boolean;
		/** The ratings could not be loaded. */
		failed?: boolean;
		/** The section title. */
		title?: string;
		/**
		 * Say that the numbers are demonstration ones in a boxed notice, not a plain line. The
		 * Ratings page does, because a tab of its own makes the numbers look more official.
		 */
		prominent?: boolean;
		/**
		 * Another player's display name, on their profile. The loading, failure and empty lines
		 * then speak about that player, not about "your" ratings.
		 */
		name?: string;
		/**
		 * Show the doubles breakdown (mixed, women's and men's doubles) after Singles and Doubles.
		 * Off leaves it out, as a profile at `/players/[code]` does.
		 */
		breakdown?: boolean;
		/**
		 * What shows at the foot of each Singles and Doubles tile, given its format: a profile's
		 * record in that format. With it, a tile leaves out its own matches-played line.
		 */
		under?: Snippet<[RatingFormat]>;
		/**
		 * Whether \`under\` shows a record for a format. The tile's own matches-played line shows
		 * unless it does, so a rating with no record still says how many matches it rests on.
		 */
		hasRecord?: (format: RatingFormat) => boolean;
		/** A link next to the title, such as the Insights link. */
		aside?: Snippet;
	} = $props();

	// Singles and Doubles are the main tiles. The doubles breakdown follows under its own group
	// label, in quieter tiles (maintainer rule, 2026-11-29). The numbers are the backend's, as
	// they are.
	const sent = $derived(ratings?.ratings ?? []);
	const pick = (formats: readonly RatingFormat[]) =>
		formats.flatMap((format) => sent.filter((rating) => rating.format === format));
	const main = $derived(pick(MAIN_FORMATS));
	const extra = $derived(breakdown ? pick(BREAKDOWN_FORMATS) : []);
	const list = $derived([...main, ...extra]);
	// Singles and Doubles always have a tile once the ratings are here. A format with no rating
	// says so in its tile (maintainer rule, 2026-12-06).
	const slots = $derived(
		MAIN_FORMATS.map((one) => ({ format: one, rating: sent.find((r) => r.format === one) ?? null }))
	);
	const breakdownId = $props.id();
	// One column below 320px of room (a 320px phone), where a Demonstration badge is wider than
	// half the row. Two from there, three from sm.
	const grid = 'grid grid-cols-1 gap-4 @xs:grid-cols-2 sm:grid-cols-3';
	const demonstration = $derived(
		ratings !== null && (ratings.demonstration || list.some((rating) => rating.demonstration))
	);
	const notice = $derived(demonstration && list.length > 0);
	// One popover for the section, not one per tile. It explains the lines the tiles show.
	const terms = $derived<InfoTerm[]>([
		RATING_TERMS.reliability,
		...(list.some((rating) => rating.importedReliability !== null) ? [RATING_TERMS.imported] : []),
		...(list.some((rating) => !rating.established) ? [RATING_TERMS.early] : []),
		...(list.some((rating) => rating.provisional) ? [RATING_TERMS.provisional] : [])
	]);
</script>

{#snippet tile(rating: Rating, quiet: boolean)}
	{@const played = formatLastPlayed(rating.lastPlayed)}
	<li>
		<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
			<span class={[quiet ? '' : 'font-medium', 'text-secondary']}>
				{FORMAT_LABELS[rating.format]}
			</span>
			<span
				class={[
					'font-semibold tracking-tight text-secondary tabular-nums',
					quiet ? 'text-2xl' : 'text-3xl'
				]}
			>
				{formatRating(rating.value)}
			</span>
			<span class="grid gap-1 text-sm text-muted">
				<ReliabilityMeter value={rating.reliability} />
				<!-- Only what the backend sent. It holds both back on a doubles category for another player. -->
				{#if rating.matchesPlayed !== null && !(under && hasRecord?.(rating.format))}
					<span>{formatMatchesPlayed(rating.matchesPlayed)}</span>
				{/if}
				{#if played}
					<span>{played}</span>
				{/if}
				{#if rating.importedReliability !== null}
					<span>
						Reliability from an external rating: {formatReliability(rating.importedReliability)}
					</span>
				{/if}
				{#if !rating.established}
					<span>Early estimate.</span>
				{/if}
				{#if rating.provisional}
					<span>May still change.</span>
				{/if}
			</span>
			{#if rating.demonstration}
				<span><Badge variant="outline">Demonstration</Badge></span>
			{/if}
			{#if !quiet}
				{@render under?.(rating.format)}
			{/if}
		</CardContent>
	</li>
{/snippet}

{#snippet empty(one: RatingFormat)}
	<li>
		<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
			<span class="font-medium text-secondary">{FORMAT_LABELS[one]}</span>
			<span class="text-muted" data-testid="no-rating">No {FORMAT_LABELS[one]} rating yet</span>
			{@render under?.(one)}
		</CardContent>
	</li>
{/snippet}

<Section {title} {aside}>
	{#snippet info()}
		{#if list.length > 0}
			<InfoPopover label="What does reliability mean?" {terms} />
		{/if}
	{/snippet}
	<!-- A container, so the tiles count columns by the width they have, not the window's. -->
	<div class="@container grid gap-4">
		{#if notice}
			{#if prominent}
				<Alert data-testid="demonstration-notice">
					<InfoIcon aria-hidden="true" />
					<AlertTitle>Demonstration numbers</AlertTitle>
					<AlertDescription>
						These are demonstration numbers while the rating method is being built.
					</AlertDescription>
				</Alert>
			{:else}
				<p class="max-w-md text-muted">
					These are demonstration numbers while the rating method is being built.
				</p>
			{/if}
		{/if}
		{#if loading}
			<LoadingState label={name ? 'Loading ratings…' : 'Loading your ratings…'} />
		{:else if failed}
			<p class="max-w-md text-muted">
				We can't load {name ? 'these' : 'your'} ratings right now. Check your connection and try again.
			</p>
		{:else if !ratings}
			<p class="max-w-md text-muted">There are no ratings to show.</p>
		{:else}
			<div class="grid gap-8" data-testid="ratings">
				<ul class={grid} data-testid="ratings-main">
					{#each slots as slot (slot.format)}
						{#if slot.rating}
							{@render tile(slot.rating, false)}
						{:else}
							{@render empty(slot.format)}
						{/if}
					{/each}
				</ul>
				{#if sent.length === 0}
					<p class="max-w-md text-muted wrap-anywhere">
						{#if name}
							{name} doesn't have a rating yet. Ratings come from confirmed matches.
						{:else}
							You don't have a rating yet. Ratings come from your confirmed matches.
						{/if}
					</p>
				{/if}
				{#if extra.length > 0}
					<!-- A group label, not a section title: the breakdown reads as secondary. -->
					<div class="grid gap-4" role="group" aria-labelledby={breakdownId}>
						<h3 id={breakdownId} class="text-base font-semibold text-secondary">
							Doubles breakdown
						</h3>
						<ul class={grid}>
							{#each extra as rating (rating.format)}
								{@render tile(rating, true)}
							{/each}
						</ul>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</Section>
