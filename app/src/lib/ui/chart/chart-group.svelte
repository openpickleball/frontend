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
		action,
		children
	}: {
		/** Left out while the section holds nothing else, so its own title is enough. */
		title?: string;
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
		/** An icon button at the end of the title row, in every state. It needs a `title`. */
		action?: Snippet;
		/** The chart. */
		children?: Snippet;
	} = $props();

	const id = $props.id();
</script>

<!-- grid-cols-1: the column can be narrower than a long title beside its button, which would
     otherwise make the page scroll sideways with large text. -->
<div
	role={title ? 'group' : undefined}
	aria-labelledby={title ? id : undefined}
	class="grid min-w-0 grid-cols-1 gap-4"
>
	{#if title}
		<div class="flex items-start justify-between gap-4">
			<h3 {id} class="min-w-0 text-base font-semibold text-secondary">{title}</h3>
			{#if action}
				<!-- A 44px button in a 24px line: the margin keeps the row as high as it is without one. -->
				<div class="-my-2.5 shrink-0">{@render action()}</div>
			{/if}
		</div>
	{/if}
	{#if state === 'full'}
		{#if summary}<ChartSummary text={summary} />{/if}
		{@render children?.()}
		{#if rows}<ChartNumbers caption={caption ?? title ?? ''} {columns} {rows} />{/if}
		{#if how}<ChartHowLink href={how} />{/if}
	{:else}
		{#if unlock}<ChartUnlock {...unlock} />{/if}
		{#if state === 'sparse'}{@render children?.()}{/if}
	{/if}
	{#if note}<p class="max-w-md text-sm text-muted">{note}</p>{/if}
</div>
