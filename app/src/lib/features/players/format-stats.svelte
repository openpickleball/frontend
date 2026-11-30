<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { FORMAT_LABELS, formatRating, formatReliability } from './ratings.js';
	import { formatAverage, formatPercentage } from './stats.js';
	import type { PlayerStatsView } from './stats.svelte.js';

	/**
	 * The stats per format, as the Ratings tab shows them: a block per format the backend sent,
	 * with every figure as sent. A null figure is left out, never shown as 0. A mean rating of the
	 * partners or opponents shows only with its reliability, as the OPEN standard requires. On a
	 * 404 the section is left out, with no word about why.
	 */
	let {
		view,
		name,
		title = 'Stats'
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
	} = $props();

	const formats = $derived(view.stats?.formats ?? []);
	const subject = $derived(name ? 'These stats' : 'Your stats');
</script>

{#snippet figure(term: string, value: string, reliability?: number)}
	<div class="grid content-start gap-1">
		<dt class="text-sm text-muted">{term}</dt>
		<dd class="grid gap-1">
			<span class="text-xl font-semibold text-secondary tabular-nums">{value}</span>
			{#if reliability !== undefined}
				<span class="text-sm text-muted">Reliability: {formatReliability(reliability)}</span>
			{/if}
		</dd>
	</div>
{/snippet}

{#if view.status !== 'idle' && view.status !== 'hidden'}
	<Section {title}>
		{#if view.status === 'loading'}
			<LoadingState label={name ? 'Loading stats…' : 'Loading your stats…'} />
		{:else if view.status === 'error'}
			<Alert variant={view.errorKind === 'network' ? 'default' : 'destructive'}>
				{#if view.errorKind === 'network'}
					<WifiOffIcon aria-hidden="true" />
					<AlertTitle>You're offline.</AlertTitle>
					<AlertDescription>
						{subject} need a connection. Check it, then try again.
					</AlertDescription>
				{:else}
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{subject} didn't load.</AlertTitle>
					<AlertDescription>
						{view.errorKind === 'throttled'
							? 'Too many requests in a short time. Wait a minute, then try again.'
							: 'Something went wrong on our side. Wait a moment, then try again.'}
					</AlertDescription>
				{/if}
				<AlertAction>
					<Button variant="outline" size="sm" onclick={() => view.retry()}>Try again</Button>
				</AlertAction>
			</Alert>
		{:else if formats.length === 0}
			<p class="max-w-md text-muted">No counted matches yet.</p>
		{:else}
			<!-- A container, so the figures count columns by the width they have, not the window's. -->
			<ul class="@container grid gap-8" data-testid="format-stats">
				{#each formats as entry (entry.format)}
					<li class="grid gap-4" data-format={entry.format}>
						<div class="flex flex-wrap items-center gap-3">
							<h3 class="text-base font-semibold text-secondary">{FORMAT_LABELS[entry.format]}</h3>
							{#if entry.demonstration}
								<Badge variant="outline">Demonstration</Badge>
							{/if}
						</div>
						<dl class="grid grid-cols-2 gap-4 @md:grid-cols-3">
							{@render figure('Played', String(entry.matchesPlayed))}
							{@render figure('Won', String(entry.wins))}
							{@render figure('Lost', String(entry.losses))}
							{#if entry.pointsWonPercentage !== null}
								{@render figure('Points won', formatPercentage(entry.pointsWonPercentage))}
							{/if}
							{#if entry.averagePointsWonPerGame !== null}
								{@render figure(
									'Points won per game',
									formatAverage(entry.averagePointsWonPerGame)
								)}
							{/if}
							{#if entry.averagePointsLostPerGame !== null}
								{@render figure(
									'Points lost per game',
									formatAverage(entry.averagePointsLostPerGame)
								)}
							{/if}
							{#if entry.averagePartnerRating !== null && entry.averagePartnerReliability !== null}
								{@render figure(
									'Average partner rating',
									formatRating(entry.averagePartnerRating),
									entry.averagePartnerReliability
								)}
							{/if}
							{#if entry.averageOpponentRating !== null && entry.averageOpponentReliability !== null}
								{@render figure(
									'Average opponent rating',
									formatRating(entry.averageOpponentRating),
									entry.averageOpponentReliability
								)}
							{/if}
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	</Section>
{/if}
