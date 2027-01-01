<script lang="ts" module>
	/** One entry in a chart's key: its word, and a swatch (a background class) unless `mark` draws it. */
	export type ChartKeyEntry = { readonly label: string; readonly swatch?: string };
</script>

<script lang="ts" generics="Entry extends ChartKeyEntry">
	import type { Snippet } from 'svelte';

	/**
	 * What a chart's colors or shapes mean, under it. Hidden from screen readers: they add nothing
	 * that a screen reader doesn't already get from the marks' names, the caption or a table.
	 */
	let {
		entries,
		mark
	}: {
		entries: readonly Entry[];
		/** Draws an entry's mark in place of the round swatch, for a chart whose marks differ by shape. */
		mark?: Snippet<[Entry]>;
	} = $props();
</script>

<ul aria-hidden="true" class="flex flex-wrap gap-x-4 gap-y-1" data-testid="chart-key">
	{#each entries as entry (entry.label)}
		<li class="flex items-center gap-2 text-sm text-muted">
			{#if mark}
				{@render mark(entry)}
			{:else}
				<!-- The swatch is a background, which high contrast mode would drop. It keeps its color
				     there, as the marks in the SVG do. -->
				<span
					class={[
						'size-2.5 shrink-0 rounded-full forced-colors:forced-color-adjust-none',
						entry.swatch
					]}
				></span>
			{/if}
			{entry.label}
		</li>
	{/each}
</ul>
