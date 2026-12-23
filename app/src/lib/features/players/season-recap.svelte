<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { CardContent } from '#lib/ui/card/index.js';
	import { ChartUnlock } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import type { SeasonRecapView } from './season-recap-view.svelte.js';
	import {
		RECAP_NOTE,
		recapRatings,
		recapRatingsTitle,
		recapTiles,
		recapTitle,
		recapUnlock
	} from './season-recap.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import type { ShareCard } from './share-card.js';
	import StatsAlert from './stats-alert.svelte';
	import type { Sharer } from './types.js';

	/**
	 * The season recap page's body (frontend#807): the year switcher, the year's figures, then the
	 * ratings around it, all as sent. Each figure and each format's ratings have their own card to
	 * share, so the player picks what to share one card at a time. The two ratings of a format never
	 * show a difference, because OPEN sends none (backend ADR 0101).
	 */
	let {
		view,
		years,
		year,
		onyear,
		sharer
	}: {
		/** The parent owns it and loads it, for `year`. */
		view: SeasonRecapView;
		/** The years to pick from: the one under way, then the one before it. */
		years: readonly [number, number];
		year: number;
		/** The player picked another year. */
		onyear: (year: number) => void;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();

	const uid = $props.id();
	const thisYear = $derived(years[0]);
	const recap = $derived(view.recap);
	const ready = $derived(recap?.state === 'ready');
	const tiles = $derived(recap && ready ? recapTiles(recap, thisYear) : []);
	const ratings = $derived(recap && ready ? recapRatings(recap, thisYear) : []);
	const demonstration = $derived(
		recap?.ratings.some((one) => one.after.demonstration || one.before?.demonstration) ?? false
	);
	// One column on a phone, two from 448px of room, as in Current ratings.
	const grid = 'grid grid-cols-1 gap-4 @md:grid-cols-2';

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the recap loads again, so put focus on the section once it settles, not
	// let it fall to the page body. A dropped retry (another year, or the page moved on) moves none.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		root?.focus();
	}
</script>

{#snippet share(card: ShareCard | null, testid: string)}
	{#if sharer && card}
		<!-- Its 44px target reaches into the tile's padding, so the tile stays the same size. -->
		<span class="-my-2.5 -mr-2.5">
			<ShareCardDialog {card} name={sharer.name} {testid} />
		</span>
	{/if}
{/snippet}

<div class="mt-8 grid justify-items-start">
	<Segmented
		name="{uid}-year"
		label="Year"
		hideLabel
		options={years.map((one) => ({ value: String(one), label: String(one) }))}
		bind:value={() => String(year), (value) => onyear(Number(value))}
	/>
</div>

{#if view.status !== 'idle'}
	<Section bind:ref={root} title={recapTitle(year, thisYear)} tabindex={-1} class="outline-none">
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your recap didn't load."
				offline="Your recap needs a connection."
				onretry={retry}
			/>
		{:else if !recap}
			<LoadingState label="Loading your recap…" />
		{:else if !ready}
			<ChartUnlock
				{...recapUnlock(recap, thisYear)}
				action={year === thisYear
					? { href: resolve(ROUTES.record), label: 'Record a match' }
					: undefined}
			/>
		{:else}
			<!-- A container, so the tiles count columns by the width they have, not the window's. -->
			<div class="@container grid gap-4">
				<ul class={grid} data-testid="recap-figures">
					{#each tiles as tile (tile.key)}
						<li>
							<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
								<span class="flex items-start justify-between gap-2">
									<span class="text-3xl font-semibold tracking-tight text-secondary tabular-nums">
										{tile.figure}
									</span>
									{@render share(tile.card, `share-recap-${tile.key}`)}
								</span>
								<span class="text-muted">{tile.caption}</span>
							</CardContent>
						</li>
					{/each}
				</ul>
				<p class="max-w-md text-sm text-muted">{RECAP_NOTE}</p>
			</div>
		{/if}
	</Section>
{/if}

{#if ratings.length > 0}
	<Section title={recapRatingsTitle(year)}>
		{#snippet tag()}
			{#if demonstration}<DemonstrationBadge yours />{/if}
		{/snippet}
		<div class="@container">
			<ul class={grid} data-testid="recap-ratings">
				{#each ratings as one (one.format)}
					<li>
						<CardContent class="h-full content-start gap-2 rounded-lg border border-line p-4">
							<span class="flex items-start justify-between gap-2">
								<span class="font-medium text-secondary">{one.label}</span>
								{@render share(one.card, `share-recap-${one.format}`)}
							</span>
							<!-- Side by side, and one under the other where the tile has no room for both. -->
							<dl class="flex flex-wrap gap-x-8 gap-y-4">
								{#each one.ratings as rating (rating.label)}
									<div class="grid content-start gap-1">
										<dt class="text-sm text-muted">{rating.label}</dt>
										<dd class="grid justify-items-start gap-1">
											<span
												class="text-3xl font-semibold tracking-tight text-secondary tabular-nums"
											>
												{rating.rating}
											</span>
											<ReliabilityMeter level={rating.level} />
										</dd>
									</div>
								{/each}
							</dl>
						</CardContent>
					</li>
				{/each}
			</ul>
		</div>
	</Section>
{/if}
