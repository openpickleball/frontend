<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { CardContent } from '#lib/ui/card/index.js';
	import { InfoPopover } from '#lib/ui/info-popover/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		BREAKDOWN_FORMATS,
		FORMAT_LABELS,
		MAIN_FORMATS,
		formatRating,
		ratingTerms
	} from './ratings.js';
	import type { PlayerRatings, Rating, RatingFormat } from './types.js';

	let {
		ratings = null,
		loading = false,
		failed = false,
		title = 'Ratings',
		name,
		breakdown = true,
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
		 * Another player's display name, on their profile. The loading, failure and empty lines
		 * then speak about that player, not about "your" ratings.
		 */
		name?: string;
		/**
		 * Show the doubles breakdown (mixed, women's and men's doubles) after Singles and Doubles.
		 * Off leaves it out, as a profile at `/players/[code]` does.
		 */
		breakdown?: boolean;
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
		MAIN_FORMATS.map((one) => ({
			format: one,
			rating: sent.find((r) => r.format === one) ?? null
		})).filter((slot) => slot.format === 'doubles' || slot.rating !== null)
	);
	const breakdownId = $props.id();
	// One column on a phone, where half the row is too narrow for a rating with its mark beside it.
	// Two from 448px of room, three from sm.
	const grid = 'grid grid-cols-1 gap-4 @md:grid-cols-2 sm:grid-cols-3';
	const demonstration = $derived(
		ratings !== null && (ratings.demonstration || list.some((rating) => rating.demonstration))
	);
	const notice = $derived(demonstration && list.length > 0);
</script>

{#snippet tile(rating: Rating, quiet: boolean)}
	<li>
		<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
			<span class={[quiet ? '' : 'font-medium', 'text-secondary']}>
				{FORMAT_LABELS[rating.format]}
			</span>
			<!-- The mark wraps under the rating where the tile has no room for both. -->
			<span class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span
					class={[
						'font-semibold tracking-tight text-secondary tabular-nums',
						quiet ? 'text-2xl' : 'text-3xl'
					]}
				>
					{formatRating(rating.value)}
				</span>
				<ReliabilityMeter level={rating.reliabilityLevel} />
			</span>
		</CardContent>
	</li>
{/snippet}

{#snippet empty(one: RatingFormat)}
	<li>
		<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
			<span class="font-medium text-secondary">{FORMAT_LABELS[one]}</span>
			<span class="text-muted" data-testid="no-rating">No {FORMAT_LABELS[one]} rating yet</span>
		</CardContent>
	</li>
{/snippet}

<Section {title} {aside} tagBelow>
	{#snippet tag()}
		{#if notice}<DemonstrationBadge />{/if}
	{/snippet}
	{#snippet info()}
		{#if list.length > 0}
			<!-- One popover for the section, not one per tile. -->
			<InfoPopover label="About these ratings" terms={ratingTerms(list)} />
		{/if}
	{/snippet}
	<!-- A container, so the tiles count columns by the width they have, not the window's. -->
	<div class="@container grid gap-4">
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
