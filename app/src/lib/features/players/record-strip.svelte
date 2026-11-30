<script lang="ts">
	import { Badge } from '#lib/ui/badge/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { FORMAT_LABELS } from './ratings.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	/**
	 * The record per format, as Home shows it: Wins, Losses and Played, as the backend sent them.
	 * A tied match counts as played but as neither a win nor a loss, so the three need not add up.
	 * Nothing is added up across formats. On a 404 the section is left out, with no word about why.
	 */
	let {
		view,
		name,
		title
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
	} = $props();

	const heading = $derived(title ?? (name ? 'Record' : 'Your record'));
	const formats = $derived(view.stats?.formats ?? []);
	const demonstration = $derived(
		formats.length > 0 &&
			(view.stats?.demonstration === true || formats.some((entry) => entry.demonstration))
	);
</script>

{#snippet badge()}
	<Badge variant="outline">Demonstration</Badge>
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section title={heading} aside={demonstration ? badge : undefined}>
		{#if view.status === 'loading'}
			<LoadingState label={name ? 'Loading the record…' : 'Loading your record…'} />
		{:else if view.status === 'error'}
			<p class="max-w-md text-muted">
				We can't load {name ? 'this' : 'your'} record right now.
			</p>
		{:else if formats.length === 0}
			<p class="max-w-md text-muted">No counted matches yet.</p>
		{:else}
			<ul class="grid divide-y divide-line" data-testid="record">
				{#each formats as entry (entry.format)}
					<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 py-4">
						<span class="font-medium text-secondary">{FORMAT_LABELS[entry.format]}</span>
						<!-- A fixed width, so the columns line up from one format to the next. -->
						<dl class="grid w-full max-w-60 grid-cols-3 gap-4">
							<div class="grid gap-1">
								<dt class="text-sm text-muted">Wins</dt>
								<dd class="text-xl font-semibold text-secondary tabular-nums">{entry.wins}</dd>
							</div>
							<div class="grid gap-1">
								<dt class="text-sm text-muted">Losses</dt>
								<dd class="text-xl font-semibold text-secondary tabular-nums">{entry.losses}</dd>
							</div>
							<div class="grid gap-1">
								<dt class="text-sm text-muted">Played</dt>
								<dd class="text-xl font-semibold text-secondary tabular-nums">
									{entry.matchesPlayed}
								</dd>
							</div>
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	</Section>
{/if}
