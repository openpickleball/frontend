<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * The box beside the active mark, at the top of the chart. With `y` and `height` it sits at the
	 * bottom for a mark in the upper half, so it stays clear of the mark and its ring as long as the
	 * box is less than half as high as the chart, with room for the ring. It opens to the right of a mark in
	 * the left half and to the left of one in the right half. It takes its own width, up to the
	 * chart's, and moves over the mark when there is too little room beside it, so it stays inside the
	 * chart and large text does not wrap into a tall, narrow box. It says
	 * what a mark's name, the caption or a table already says, so it is hidden from screen readers.
	 */
	let {
		x,
		y,
		width,
		height,
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
		/** The active mark's x in the SVG. */
		x: number;
		/** The active mark's y in the SVG, to keep the box clear of it. Needs `height`. */
		y?: number;
		/** The SVG's width. */
		width: number;
		/** The SVG's height. */
		height?: number;
		children: Snippet;
	} = $props();

	// The box's own width, read before the browser paints it.
	let box = $state(0);
	const GAP = 16;
	const low = $derived(y !== undefined && height !== undefined && y <= height / 2);
	/** How far in from the side it opens on: beside the mark, or less when it would not fit. */
	const inset = (beside: number) => `${Math.min(beside, Math.max(0, width - box))}px`;
</script>

<div
	aria-hidden="true"
	data-testid="chart-tooltip"
	bind:offsetWidth={box}
	class={[
		'pointer-events-none absolute grid w-max max-w-full gap-1 rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-md',
		low ? 'bottom-0' : 'top-0'
	]}
	style:left={x <= width / 2 ? inset(x + GAP) : undefined}
	style:right={x > width / 2 ? inset(width - x + GAP) : undefined}
	{...rest}
>
	{@render children()}
</div>
