<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { Badge } from '#lib/ui/badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import {
		BREAKDOWN_FORMATS,
		FORMAT_LABELS,
		MAIN_FORMATS,
		formatRating,
		formatReliability
	} from './ratings.js';
	import { formatAverage, formatPercentage } from './stats.js';
	import StatsAlert from './stats-alert.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { FormatStats, RatingFormat } from './types.js';

	/**
	 * The stats per format, as the Ratings tab shows them: a block per format the backend sent,
	 * with every figure as sent. A null figure is left out, never shown as 0. A mean rating of the
	 * partners or opponents shows only when the backend sent its reliability too, as the OPEN
	 * standard requires, and the reliability shows under it unless `reliability` is off. Singles
	 * and Doubles come first, each a group, then the doubles breakdown under one group label,
	 * quieter. On a 404 the section is left out, with no word about why.
	 *
	 * With `format` it shows that one format instead: the one the page's picker shows
	 * (frontend#408), as a plain group with no breakdown label.
	 */
	let {
		view,
		name,
		title = 'Stats',
		breakdown = true,
		reliability = true,
		format,
		aside
	}: {
		/** The stats. The parent owns it and loads it. */
		view: PlayerStatsView;
		/**
		 * Another player's display name, on their profile. The loading and failure lines then
		 * speak about that player's stats, not "your" stats.
		 */
		name?: string;
		/** The section title. */
		title?: string;
		/**
		 * Show the doubles breakdown (mixed, women's and men's doubles) after Singles and Doubles.
		 * Off leaves it out, as a profile at `/players/[code]` does.
		 */
		breakdown?: boolean;
		/**
		 * Show "Reliability: N out of 100" under each mean partner and opponent rating. Off leaves the
		 * line out, as a profile at `/players/[code]` does, which shows reliability once, on the
		 * rating tiles. A mean still shows only when the backend sent its reliability too.
		 */
		reliability?: boolean;
		/** The one format to show, picked at the top of the page. */
		format?: RatingFormat;
		/** A link next to the title, such as the partner stats link. */
		aside?: Snippet;
	} = $props();

	const sent = $derived(view.stats?.formats ?? []);
	const pick = (formats: readonly RatingFormat[]) =>
		formats.flatMap((format) => sent.filter((entry) => entry.format === format));
	const main = $derived(pick(MAIN_FORMATS));
	const extra = $derived(breakdown ? pick(BREAKDOWN_FORMATS) : []);
	const formats = $derived([...main, ...extra]);
	// With a format: its stats, or null when no match in it counted yet.
	const chosen = $derived(format ? (sent.find((entry) => entry.format === format) ?? null) : null);
	const breakdownId = $props.id();
	const subject = $derived(name ? 'These stats' : 'Your stats');

	let root = $state<HTMLElement | null>(null);

	// Try again is gone while the stats load again, so put focus on the section once they settle,
	// not let it fall to the page body. When a 404 then leaves the section out, focus goes to the
	// page title. A dropped retry (the page moved on) moves no focus.
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		(root?.isConnected ? root : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}
</script>

{#snippet figure(term: string, value: string, quiet: boolean, meanReliability?: number)}
	<div class="grid content-start gap-1">
		<dt class="text-sm text-muted">{term}</dt>
		<dd class="grid gap-1">
			<span class={['font-semibold text-secondary tabular-nums', quiet ? 'text-lg' : 'text-xl']}>
				{value}
			</span>
			{#if meanReliability !== undefined && reliability}
				<span class="text-sm text-muted">Reliability: {formatReliability(meanReliability)}</span>
			{/if}
		</dd>
	</div>
{/snippet}

{#snippet demo(entry: FormatStats)}
	{#if entry.demonstration}
		<Badge variant="outline">Demonstration</Badge>
	{/if}
{/snippet}

{#snippet demoAside()}
	<Badge variant="outline">Demonstration</Badge>
{/snippet}

{#snippet figures(entry: FormatStats, quiet: boolean)}
	<dl class="grid grid-cols-2 gap-4 @md:grid-cols-3">
		{@render figure('Played', String(entry.matchesPlayed), quiet)}
		{@render figure('Won', String(entry.wins), quiet)}
		{@render figure('Lost', String(entry.losses), quiet)}
		{#if entry.pointsWonPercentage !== null}
			{@render figure('Points won', formatPercentage(entry.pointsWonPercentage), quiet)}
		{/if}
		{#if entry.averagePointsWonPerGame !== null}
			{@render figure('Points won per game', formatAverage(entry.averagePointsWonPerGame), quiet)}
		{/if}
		{#if entry.averagePointsLostPerGame !== null}
			{@render figure('Points lost per game', formatAverage(entry.averagePointsLostPerGame), quiet)}
		{/if}
		{#if entry.averagePartnerRating !== null && entry.averagePartnerReliability !== null}
			{@render figure(
				'Average partner rating',
				formatRating(entry.averagePartnerRating),
				quiet,
				entry.averagePartnerReliability
			)}
		{/if}
		{#if entry.averageOpponentRating !== null && entry.averageOpponentReliability !== null}
			{@render figure(
				'Average opponent rating',
				formatRating(entry.averageOpponentRating),
				quiet,
				entry.averageOpponentReliability
			)}
		{/if}
	</dl>
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section bind:ref={root} {title} tabindex={-1} class="outline-none" {aside}>
		{#if view.status === 'ready' && chosen?.demonstration}
			<!-- Under the title, as on Rating history. -->
			<div class="mb-4">{@render demoAside()}</div>
		{/if}
		{#if view.status === 'loading'}
			<LoadingState label={name ? 'Loading stats…' : 'Loading your stats…'} />
		{:else if view.status === 'error'}
			<StatsAlert
				kind={view.errorKind}
				failed="{subject} didn't load."
				offline="{subject} need a connection."
				onretry={retry}
			/>
		{:else if sent.length === 0}
			<p class="max-w-md text-muted">No counted matches yet.</p>
		{:else if format && !chosen}
			<p class="max-w-md text-muted">No counted {FORMAT_LABELS[format]} matches yet.</p>
		{:else if !format && formats.length === 0}
			<!-- Only breakdown formats, with the breakdown left out. -->
			<p class="max-w-md text-muted">No counted Singles or Doubles matches yet.</p>
		{:else}
			<!-- A container, so the figures count columns by the width they have, not the window's. -->
			<div class="@container grid gap-8" data-testid="format-stats">
				{#if chosen}
					<!-- A list of one, like the stacked view, with no format heading: the picker names
					     the format. Its Demonstration label sits next to the Stats title instead. -->
					<ul class="grid gap-8">
						<li class="grid gap-4" data-format={chosen.format}>
							{@render figures(chosen, false)}
						</li>
					</ul>
				{:else}
					{#if main.length > 0}
						<ul class="grid gap-8">
							{#each main as entry (entry.format)}
								<li class="grid gap-4" data-format={entry.format}>
									<div class="flex flex-wrap items-center gap-3">
										<h3 class="text-base font-semibold text-secondary">
											{FORMAT_LABELS[entry.format]}
										</h3>
										{@render demo(entry)}
									</div>
									{@render figures(entry, false)}
								</li>
							{/each}
						</ul>
					{/if}
					{#if extra.length > 0}
						<!-- A group label, not a section title: the breakdown reads as secondary, and its
					     formats are plain names under it, not headings of their own. -->
						<div class="grid gap-4" role="group" aria-labelledby={breakdownId}>
							<h3 id={breakdownId} class="text-base font-semibold text-secondary">
								Doubles breakdown
							</h3>
							<ul class="grid gap-8">
								{#each extra as entry (entry.format)}
									<li class="grid gap-2" data-format={entry.format}>
										<div class="flex flex-wrap items-center gap-3">
											<p class="text-secondary" data-testid="breakdown-format">
												{FORMAT_LABELS[entry.format]}
											</p>
											{@render demo(entry)}
										</div>
										{@render figures(entry, true)}
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				{/if}
			</div>
		{/if}
	</Section>
{/if}
