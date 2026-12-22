<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChartHowLink from './chart-how-link.svelte';
	import ChartNumbers, { type ChartColumn, type ChartRow } from './chart-numbers.svelte';
	import type { ChartState } from './chart-section.svelte';
	import ChartSummary from './chart-summary.svelte';
	import ChartUnlock, { type ChartUnlockProps } from './chart-unlock.svelte';

	/**
	 * One question inside a section that holds several (frontend#788): the parts of a
	 * `ChartSection` in the same order, under a group label (an `h3`) instead of in a `Section`.
	 * A group of plain figures has no `summary` and no table. One with a chart passes both.
	 */
	let {
		title,
		state,
		summary,
		caption,
		columns = [],
		rows,
		how,
		unlock,
		note,
		children
	}: {
		title: string;
		state: ChartState;
		/** The chart's main point, one sentence. Shown when full. */
		summary?: string;
		/** The table's caption. */
		caption?: string;
		columns?: readonly ChartColumn[];
		/** Built from the same values the chart draws. No rows given, no table. */
		rows?: readonly ChartRow[];
		/** The How this works address, when there is one. */
		how?: string;
		/** What an empty or sparse chart says. */
		unlock?: ChartUnlockProps;
		/** A line that holds in every state, such as what a word means. Last. */
		note?: string;
		/** The chart. */
		children?: Snippet;
	} = $props();

	const id = $props.id();
</script>

<div role="group" aria-labelledby={id} class="grid min-w-0 gap-4">
	<h3 {id} class="text-base font-semibold text-secondary">{title}</h3>
	{#if state === 'full'}
		{#if summary}<ChartSummary text={summary} />{/if}
		{@render children?.()}
		{#if rows}<ChartNumbers caption={caption ?? title} {columns} {rows} />{/if}
		{#if how}<ChartHowLink href={how} />{/if}
	{:else}
		{#if unlock}<ChartUnlock {...unlock} />{/if}
		{#if state === 'sparse'}{@render children?.()}{/if}
	{/if}
	{#if note}<p class="max-w-md text-sm text-muted">{note}</p>{/if}
</div>
