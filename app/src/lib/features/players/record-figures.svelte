<script lang="ts">
	import type { WinLossRecord } from './types.js';

	/**
	 * Wins, Losses and Played, as the backend sent them, in three equal columns. A tied match counts
	 * as played but as neither a win nor a loss, so the three need not add up. Nothing is worked out
	 * here. `RecordStrip`, `PartnerRecords` and `HeadToHead` share it, so their columns line up.
	 */
	let {
		record,
		quiet = false
	}: {
		record: WinLossRecord;
		/** Smaller figures, for a secondary row such as the doubles breakdown. */
		quiet?: boolean;
	} = $props();
</script>

{#snippet pair(term: string, value: number)}
	<div class="grid gap-1">
		<dt class="text-sm text-muted">{term}</dt>
		<dd class={['font-semibold text-secondary tabular-nums', quiet ? 'text-lg' : 'text-xl']}>
			{value}
		</dd>
	</div>
{/snippet}

<!-- The full width in three equal columns, so the columns line up from one row to the next, and
     each has room at 320px. -->
<dl class="grid grid-cols-3 gap-4">
	{@render pair('Wins', record.wins)}
	{@render pair('Losses', record.losses)}
	{@render pair('Played', record.matchesPlayed)}
</dl>
