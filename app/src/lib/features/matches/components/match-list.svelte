<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Match, PlayerCode } from '#lib/domain/index.js';
	import MatchRow from './match-row.svelte';

	type Rows =
		| {
				/** The signed-in player's code, for the default row (`MatchRow`). */
				you: PlayerCode;
				row?: never;
		  }
		| {
				you?: never;
				/** Draws each row instead of `MatchRow`, such as on a player's profile. */
				row: Snippet<[Match]>;
		  };

	let {
		matches,
		you,
		row,
		label,
		inSection = false,
		underTitle = false
	}: Rows & {
		matches: readonly Match[];
		/** Names the list for screen readers. */
		label: string;
		/**
		 * The list sits right under a section title, whose line is just above. The first row then
		 * drops its top border, so there are never two lines in a row.
		 */
		underTitle?: boolean;
		/**
		 * The list sits in a section. It drops its bottom border, because the line above the next
		 * section closes it.
		 */
		inSection?: boolean;
	} = $props();
</script>

<ul class={['grid', !inSection && 'border-b border-line']} aria-label={label}>
	{#each matches as match (match.code)}
		<!-- `min-w-0`: a grid item is as wide as its text otherwise, and an app's name can be long. -->
		<li class={['min-w-0 border-t border-line', underTitle && 'first:border-t-0']}>
			{#if row}
				{@render row(match)}
			{:else if you}
				<MatchRow {match} {you} />
			{/if}
		</li>
	{/each}
</ul>
