<script lang="ts">
	import { Badge } from '#lib/ui/badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { BREAKDOWN_FORMATS, FORMAT_LABELS, MAIN_FORMATS } from './ratings.js';
	import RecordFigures from './record-figures.svelte';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { FormatStats, RatingFormat } from './types.js';

	/**
	 * The record per format, as Home shows it: Wins, Losses and Played, as the backend sent them.
	 * A tied match counts as played but as neither a win nor a loss, so the three need not add up.
	 * Nothing is added up across formats. Singles and Doubles come first, then the doubles
	 * breakdown under its own group label, quieter. On a 404 the section is left out, with no word
	 * about why.
	 */
	let {
		view,
		name,
		title,
		breakdown = true
	}: {
		/** The stats. The parent owns it and loads it. */
		view: PlayerStatsView;
		/**
		 * Another player's display name, on their profile. The loading and failure lines then
		 * speak about that player's record, not "your" record.
		 */
		name?: string;
		/**
		 * The section title. "Your record" by default, or "Record" with a `name`. Not plain "Record"
		 * for your own: the nav's Record tab records a match.
		 */
		title?: string;
		/**
		 * Show the doubles breakdown (mixed, women's and men's doubles) after Singles and Doubles.
		 * Off leaves it out, as a profile at `/players/[code]` does.
		 */
		breakdown?: boolean;
	} = $props();

	const heading = $derived(title ?? (name ? 'Record' : 'Your record'));
	const sent = $derived(view.stats?.formats ?? []);
	const pick = (formats: readonly RatingFormat[]) =>
		formats.flatMap((format) => sent.filter((entry) => entry.format === format));
	const main = $derived(pick(MAIN_FORMATS));
	const extra = $derived(breakdown ? pick(BREAKDOWN_FORMATS) : []);
	const formats = $derived([...main, ...extra]);
	const demonstration = $derived(
		formats.length > 0 &&
			(view.stats?.demonstration === true || formats.some((entry) => entry.demonstration))
	);
	const breakdownId = $props.id();
</script>

{#snippet badge()}
	<Badge variant="outline">Demonstration</Badge>
{/snippet}

{#snippet rows(list: FormatStats[], quiet: boolean)}
	{#each list as entry (entry.format)}
		<li class="grid gap-2 py-4">
			<span class={quiet ? 'text-secondary' : 'font-medium text-secondary'}>
				{FORMAT_LABELS[entry.format]}
			</span>
			<RecordFigures record={entry} {quiet} />
		</li>
	{/each}
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section title={heading} aside={demonstration ? badge : undefined}>
		{#if view.status === 'loading'}
			<LoadingState label={name ? 'Loading the record…' : 'Loading your record…'} />
		{:else if view.status === 'error'}
			<p class="max-w-md text-muted">
				We can't load {name ? 'this' : 'your'} record right now.
			</p>
		{:else if formats.length === 0 && sent.length > 0}
			<!-- Only breakdown formats, with the breakdown left out. -->
			<p class="max-w-md text-muted">No counted Singles or Doubles matches yet.</p>
		{:else if formats.length === 0}
			<p class="max-w-md text-muted">No counted matches yet.</p>
		{:else}
			{#if main.length > 0}
				<ul class="grid divide-y divide-line" data-testid="record">
					{@render rows(main, false)}
				</ul>
			{/if}
			{#if extra.length > 0}
				<!-- A group label, not a section title: the breakdown reads as secondary. -->
				<div class="mt-8" role="group" aria-labelledby={breakdownId}>
					<h3 id={breakdownId} class="text-base font-semibold text-secondary">Doubles breakdown</h3>
					<ul class="grid divide-y divide-line" data-testid="record-breakdown">
						{@render rows(extra, true)}
					</ul>
				</div>
			{/if}
		{/if}
	</Section>
{/if}
