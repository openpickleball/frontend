<script lang="ts">
	import type { Snippet } from 'svelte';
	import { loadFailedText, type AppErrorKind } from '#lib/api/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { CardContent } from '#lib/ui/card/index.js';
	import { InfoPopover } from '#lib/ui/info-popover/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { FORMAT_LABELS, MAIN_FORMATS, formatRating, ratingTerms } from './ratings.js';
	import { engineVersion as readEngineVersion } from './services.js';
	import type { PlayerRatings, Rating, RatingFormat } from './types.js';

	let {
		ratings = null,
		loading = false,
		failure = null,
		title = 'Ratings',
		name,
		yours = false,
		aside,
		action,
		foot,
		engineVersion = readEngineVersion
	}: {
		/** What the backend sent, or `null` when it had none to show (a 404). */
		ratings?: PlayerRatings | null;
		loading?: boolean;
		/** Why the ratings could not be loaded, or null. */
		failure?: AppErrorKind | null;
		/** The section title. */
		title?: string;
		/**
		 * Another player's display name, on their profile. The loading, failure and empty lines
		 * then speak about that player, not about "your" ratings.
		 */
		name?: string;
		/**
		 * The ratings are the signed-in player's own, so their label may say "your", and the popover
		 * gives the next step toward Reliable (frontend#576).
		 */
		yours?: boolean;
		/** A link next to the title, such as the Insights link. */
		aside?: Snippet;
		/**
		 * A control at the top right of each tile that has a rating, such as Share (frontend#797).
		 * It is given the rating, and may draw nothing.
		 */
		action?: Snippet<[Rating]>;
		/**
		 * What goes under the tiles, such as Home's "Share your player card" (frontend#922). Shown
		 * only with a Doubles or Singles rating, and given those, Doubles first.
		 */
		foot?: Snippet<[Rating[]]>;
		/**
		 * The engine version, for the link to how reliability is calculated. The app's cached read
		 * of `status_ratings` unless a test gives its own.
		 */
		engineVersion?: () => Promise<string | null>;
	} = $props();

	// Singles and Doubles are the only tiles (maintainer rule, 2026-11-29). The numbers are the
	// backend's, as they are.
	const sent = $derived(ratings?.ratings ?? []);
	const list = $derived(
		MAIN_FORMATS.flatMap((format) => sent.filter((rating) => rating.format === format))
	);
	// Singles and Doubles always have a tile once the ratings are here. A format with no rating
	// says so in its tile (maintainer rule, 2026-12-06).
	const slots = $derived(
		MAIN_FORMATS.map((one) => ({
			format: one,
			rating: sent.find((r) => r.format === one) ?? null
		})).filter((slot) => slot.format === 'doubles' || slot.rating !== null)
	);
	// One column on a phone, where half the row is too narrow for a rating with its mark beside it.
	// Two from 448px of room.
	const grid = 'grid grid-cols-1 gap-4 @md:grid-cols-2';
	const demonstration = $derived(
		ratings !== null && (ratings.demonstration || list.some((rating) => rating.demonstration))
	);
	const notice = $derived(demonstration && list.length > 0);

	// The version is read only when the popover has a rating to explain. Until it comes, or when
	// the read fails, the popover shows without the link.
	let version = $state<string | null>(null);
	const explains = $derived(list.length > 0);
	$effect(() => {
		if (!explains) return;
		let live = true;
		void engineVersion().then((answer) => {
			if (live) version = answer;
		});
		return () => {
			live = false;
		};
	});
</script>

{#snippet tile(rating: Rating)}
	<li>
		<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
			<span class="flex items-start justify-between gap-2">
				<span class="font-medium text-secondary">
					{FORMAT_LABELS[rating.format]}
				</span>
				<!-- Its 44px target reaches into the tile's padding, so the tile stays the same size. -->
				{#if action}<span class="-mt-2.5 -mr-2.5 -mb-2.5">{@render action(rating)}</span>{/if}
			</span>
			<!-- The mark wraps under the rating where the tile has no room for both. -->
			<span class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="text-3xl font-semibold tracking-tight text-secondary tabular-nums">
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
		{#if notice}<DemonstrationBadge {yours} />{/if}
	{/snippet}
	{#snippet info()}
		{#if list.length > 0}
			<!-- One popover for the section, not one per tile. -->
			<InfoPopover label="About these ratings" terms={ratingTerms(list, version, yours)} />
		{/if}
	{/snippet}
	<!-- A container, so the tiles count columns by the width they have, not the window's. -->
	<div class="@container grid gap-4">
		{#if loading}
			<LoadingState label={name ? 'Loading ratings…' : 'Loading your ratings…'} />
		{:else if failure}
			<p class="max-w-md text-muted">
				{loadFailedText(failure, name ? 'these ratings' : 'your ratings')}
			</p>
		{:else if !ratings}
			<p class="max-w-md text-muted">There are no ratings to show.</p>
		{:else}
			<div class="grid gap-8" data-testid="ratings">
				<ul class={grid} data-testid="ratings-main">
					{#each slots as slot (slot.format)}
						{#if slot.rating}
							{@render tile(slot.rating)}
						{:else}
							{@render empty(slot.format)}
						{/if}
					{/each}
				</ul>
				{#if sent.length === 0}
					<p class="max-w-md text-muted wrap-anywhere">
						{#if name}
							{name} doesn't have a rating yet. Ratings come from matches that count.
						{:else}
							You don't have a rating yet. Ratings come from your matches that count.
						{/if}
					</p>
				{/if}
			</div>
			{#if list.length > 0}{@render foot?.(list)}{/if}
		{/if}
	</div>
</Section>
