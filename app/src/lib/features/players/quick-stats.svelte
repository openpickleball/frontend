<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/ui/button/index.js';
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { RatingFormat } from './types.js';

	/**
	 * A quick line of the picked format's stats on a profile, "Played N · Won N · Lost N", then the
	 * link to the "Ratings and stats" page, which has the rest. The figures are the ones the
	 * backend sent, never added up here. A format with no counted match shows no line, only the
	 * link. With no stats to show (a 404, which the backend sends for a private player alike),
	 * nothing.
	 */
	let {
		view,
		format,
		href
	}: {
		/** The stats. The parent owns it and loads it. */
		view: PlayerStatsView;
		/** The format the page's picker shows. */
		format: RatingFormat;
		/** The "Ratings and stats" page. */
		href: string;
	} = $props();

	const entry = $derived(view.stats?.formats.find((one) => one.format === format) ?? null);
</script>

{#if view.status === 'ready'}
	<div class="mt-8 grid justify-items-start gap-2">
		{#if entry}
			<p class="text-secondary tabular-nums" data-testid="quick-stats">
				<span class="text-muted">Played</span>
				{entry.matchesPlayed}
				<span class="text-muted" aria-hidden="true">·</span>
				<span class="text-muted">Won</span>
				{entry.wins}
				<span class="text-muted" aria-hidden="true">·</span>
				<span class="text-muted">Lost</span>
				{entry.losses}
			</p>
		{/if}
		<Button variant="link" {href} class="-ml-1">
			Ratings and stats
			<ArrowRightIcon aria-hidden="true" />
		</Button>
	</div>
{/if}
