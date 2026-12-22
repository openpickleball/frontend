<script lang="ts" module>
	/** How much a chart has to show: nothing, too little for its point, or enough. */
	export type ChartState = 'empty' | 'sparse' | 'full';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Section } from '#lib/ui/section/index.js';
	import ChartHowLink from './chart-how-link.svelte';
	import ChartNumbers, { type ChartColumn, type ChartRow } from './chart-numbers.svelte';
	import ChartSummary from './chart-summary.svelte';
	import ChartUnlock, { type ChartUnlockProps } from './chart-unlock.svelte';

	/**
	 * A chart's section (frontend#787). Full: the summary, the chart, See the numbers and, when
	 * given, How this works. Empty or sparse: what there is and what unlocks the rest, then the
	 * chart when a sparse one is passed (what exists, such as one dot).
	 */
	let {
		ref = $bindable(null),
		title,
		tag,
		aside,
		info,
		state,
		summary,
		caption,
		columns,
		rows,
		how,
		unlock,
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'title'> & {
		/** The section element, for focus after a retry. */
		ref?: HTMLElement | null;
		title: string;
		tag?: Snippet;
		aside?: Snippet;
		info?: Snippet;
		state: ChartState;
		/** The chart's main point, one sentence. Shown when full. */
		summary: string;
		/** The table's caption. */
		caption: string;
		columns: readonly ChartColumn[];
		/** Built from the same values the chart draws. */
		rows: readonly ChartRow[];
		/** The How this works address, when there is one. */
		how?: string;
		/** What an empty or sparse chart says. */
		unlock?: ChartUnlockProps;
		/** The chart. */
		children?: Snippet;
	} = $props();
</script>

<Section bind:ref {title} {tag} {aside} {info} {...rest}>
	<div class="grid min-w-0 gap-4">
		{#if state === 'full'}
			<ChartSummary text={summary} />
			{@render children?.()}
			<ChartNumbers {caption} {columns} {rows} />
			{#if how}<ChartHowLink href={how} />{/if}
		{:else}
			{#if unlock}<ChartUnlock {...unlock} />{/if}
			{#if state === 'sparse'}{@render children?.()}{/if}
		{/if}
	</div>
</Section>
