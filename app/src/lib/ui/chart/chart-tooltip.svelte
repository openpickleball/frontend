<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * The box beside the active mark, at the top of the plot. It opens to the right of a mark in
	 * the left half and to the left of one in the right half, so it stays inside the chart. It says
	 * what a mark's name, the caption or a table already says, so it is hidden from screen readers.
	 */
	let {
		x,
		width,
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
		/** The active mark's x in the SVG. */
		x: number;
		/** The SVG's width. */
		width: number;
		children: Snippet;
	} = $props();
</script>

<div
	aria-hidden="true"
	data-testid="chart-tooltip"
	class="pointer-events-none absolute top-0 grid gap-1 rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-md"
	style:left={x <= width / 2 ? `${x + 16}px` : undefined}
	style:right={x > width / 2 ? `${width - x + 16}px` : undefined}
	{...rest}
>
	{@render children()}
</div>
