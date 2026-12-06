<script lang="ts">
	import type { PlayerStatsView } from './stats.svelte.js';
	import type { RatingFormat } from './types.js';

	/**
	 * A format's record under its rating tile, "Played N · Won N · Lost N". The figures are the
	 * ones the backend sent, never added up here. A format with no counted match shows no line.
	 */
	let {
		view,
		format
	}: {
		/** The stats. The parent owns it and loads it. */
		view: PlayerStatsView;
		format: RatingFormat;
	} = $props();

	const entry = $derived(view.stats?.formats.find((one) => one.format === format) ?? null);
</script>

{#if view.status === 'ready' && entry}
	<span
		class="flex flex-wrap gap-x-2 text-sm text-secondary tabular-nums"
		data-testid="record-line"
	>
		<span class="whitespace-nowrap">
			<span class="text-muted">Played</span>
			{entry.matchesPlayed}
		</span>
		<span class="whitespace-nowrap"><span class="text-muted">Won</span> {entry.wins}</span>
		<span class="whitespace-nowrap"><span class="text-muted">Lost</span> {entry.losses}</span>
	</span>
{/if}
