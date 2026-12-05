<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import InfoIcon from '@lucide/svelte/icons/info';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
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
		details = false,
		compact = false,
		prominent = false,
		name,
		breakdown = true,
		format
	}: {
		/** What the backend sent, or `null` when it had none to show (a 404). */
		ratings?: PlayerRatings | null;
		loading?: boolean;
		/** The ratings could not be loaded. */
		failed?: boolean;
		/** The section title. */
		title?: string;
		/** Link to the Ratings page next to the title, as Home does. */
		details?: boolean;
		/**
		 * Tiles with only the format, the number and the Demonstration badge, and no reliability
		 * popover, as on Home. The Ratings page shows the reliability lines and explains them.
		 */
		compact?: boolean;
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
		 * The one format a page's picker shows (frontend#408): its tile alone, at most `max-w-md`
		 * wide, or a line saying there is none yet. Left out, every format shows, as on Home.
		 */
		format?: RatingFormat;
	} = $props();

	// Singles and Doubles are the main tiles. The doubles breakdown follows under its own group
	// label, in quieter tiles (maintainer rule, 2026-11-29). The numbers are the backend's, as
	// they are.
	const sent = $derived(ratings?.ratings ?? []);
	const pick = (formats: readonly RatingFormat[]) =>
		formats.flatMap((format) => sent.filter((rating) => rating.format === format));
	const main = $derived(pick(format ? [format] : MAIN_FORMATS));
	const extra = $derived(breakdown && !format ? pick(BREAKDOWN_FORMATS) : []);
	const list = $derived([...main, ...extra]);
	const breakdownId = $props.id();
	// One column below 320px of room (a 320px phone), where a Demonstration badge is wider than
	// half the row. Two from there, three from sm. One picked format is one tile, no wider than a
	// paragraph.
	const grid = $derived(
		format ? 'grid max-w-md gap-4' : 'grid grid-cols-1 gap-4 @xs:grid-cols-2 sm:grid-cols-3'
	);
	const demonstration = $derived(
		ratings !== null && (ratings.demonstration || list.some((rating) => rating.demonstration))
	);
	// With a picked format, the notice stays while the player holds any rating, even none in the
	// picked one, since the stats and chart below are demonstration numbers too.
	const notice = $derived(demonstration && (format ? sent.length : list.length) > 0);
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
			{#if !compact}
				<span class="grid gap-1 text-sm text-muted">
					<ReliabilityMeter value={rating.reliability} />
					<!-- Only what the backend sent. It holds both back on a doubles category for another player. -->
					{#if rating.matchesPlayed !== null}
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
			{/if}
			{#if rating.demonstration}
				<span><Badge variant="outline">Demonstration</Badge></span>
			{/if}
		</CardContent>
	</li>
{/snippet}

{#snippet detailsLink()}
	<Button href={resolve(ROUTES.ratings)} variant="link">
		Details
		<ArrowRightIcon aria-hidden="true" />
	</Button>
{/snippet}

<Section {title} aside={details ? detailsLink : undefined}>
	{#snippet info()}
		{#if list.length > 0 && !compact}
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
		{:else if format && list.length === 0 && sent.length > 0}
			<!-- Ratings in other formats, not the picked one. With none at all, the line below says
			     where ratings come from. -->
			<p class="max-w-md text-muted wrap-anywhere">
				{name ? `${name} doesn't` : "You don't"} have a {FORMAT_LABELS[format]} rating yet.
			</p>
		{:else if list.length === 0 && sent.length > 0}
			<!-- Only breakdown ratings, with the breakdown left out: the player has ratings, just not
			     these. -->
			<p class="max-w-md text-muted wrap-anywhere">
				{#if name}
					{name} doesn't have a Singles or Doubles rating yet.
				{:else}
					You don't have a Singles or Doubles rating yet.
				{/if}
			</p>
		{:else if list.length === 0}
			<p class="max-w-md text-muted wrap-anywhere">
				{#if name}
					{name} doesn't have a rating yet. Ratings come from confirmed matches.
				{:else}
					You don't have a rating yet. Ratings come from your confirmed matches.
				{/if}
			</p>
		{:else}
			<div class="grid gap-8" data-testid="ratings">
				{#if main.length > 0}
					<ul class={grid} data-testid="ratings-main">
						{#each main as rating (rating.format)}
							{@render tile(rating, false)}
						{/each}
					</ul>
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
