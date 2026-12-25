<script lang="ts" generics="Recap extends RecapCounts & { ratings?: readonly YearRating[] }">
	import { tick, type Snippet } from 'svelte';
	import { CardContent } from '#lib/ui/card/index.js';
	import { ChartUnlock, type ChartUnlockProps } from '#lib/ui/chart/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { RECAP_NOTE, type RecapRating, type RecapTile } from './recap.js';
	import type { RecapView } from './recap-view.svelte.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import type { ShareCard } from './share-card.js';
	import StatsAlert from './stats-alert.svelte';
	import type { RecapCounts, Sharer, YearRating } from './types.js';

	/**
	 * What every recap page shows under its picker (frontend#807, frontend#915): the figures, then
	 * the ratings around the time it covers, all as sent, and the states without them. Each figure
	 * and each format's ratings have their own card to share, so the player picks what to share one
	 * card at a time. The two ratings of a format never show a difference, because OPEN sends none
	 * (backend ADR 0101).
	 */
	let {
		view,
		title,
		tiles,
		unlock,
		ratings,
		missing,
		aside,
		sharer
	}: {
		/** The parent owns it and loads it. */
		view: Pick<RecapView<unknown, Recap>, 'status' | 'recap' | 'errorKind' | 'retry'>;
		/** Names the section with the figures. */
		title: string;
		/** The figures of a ready recap. */
		tiles: (recap: Recap) => RecapTile[];
		/** What a recap with too few matches says. */
		unlock: (recap: Recap) => ChartUnlockProps;
		/** The section with the ratings of a ready recap. */
		ratings?: { title: string; of: (recap: Recap) => RecapRating[] };
		/** What the page says when the backend has no such recap. Only an event's can be missing. */
		missing?: ChartUnlockProps;
		/** Beside the title of a ready recap, such as a link. */
		aside?: Snippet;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();

	const recap = $derived(view.recap);
	const ready = $derived(recap?.state === 'ready');
	const figures = $derived(recap && ready ? tiles(recap) : []);
	const around = $derived(recap && ready && ratings ? ratings.of(recap) : []);
	const demonstration = $derived(
		recap?.ratings?.some((one) => one.after.demonstration || one.before?.demonstration) ?? false
	);
	// One column on a phone, two from 448px of room, as in Current ratings.
	const grid = 'grid grid-cols-1 gap-4 @md:grid-cols-2';

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the recap loads again, so put focus on the section once it settles, not
	// let it fall to the page body. A dropped retry (another pick, or the page moved on) moves none.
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

{#if view.status !== 'idle'}
	<Section
		bind:ref={root}
		{title}
		aside={ready ? aside : undefined}
		tabindex={-1}
		class="wrap-anywhere outline-none"
	>
		{#if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="Your recap didn't load."
				offline="Your recap needs a connection."
				onretry={retry}
			/>
		{:else if view.status === 'missing' && missing}
			<ChartUnlock {...missing} />
		{:else if !recap}
			<LoadingState label="Loading your recap…" />
		{:else if !ready}
			<ChartUnlock {...unlock(recap)} />
		{:else}
			<!-- A container, so the tiles count columns by the width they have, not the window's. -->
			<div class="@container grid gap-4">
				<ul class={grid} data-testid="recap-figures">
					{#each figures as tile (tile.key)}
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

{#if ratings && around.length > 0}
	<Section title={ratings.title}>
		{#snippet tag()}
			{#if demonstration}<DemonstrationBadge yours />{/if}
		{/snippet}
		<div class="@container">
			<ul class={grid} data-testid="recap-ratings">
				{#each around as one (one.format)}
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
