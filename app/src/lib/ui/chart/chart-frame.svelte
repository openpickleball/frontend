<script lang="ts" module>
	/** The space between the SVG's edge and the plot, for the axis labels. */
	export type ChartPad = { top: number; right: number; bottom: number; left: number };

	/** The plot's box inside the SVG, in pixels, handed to the frame's children. */
	export type ChartPlot = {
		width: number;
		height: number;
		left: number;
		right: number;
		top: number;
		bottom: number;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { ChartPointer } from './pointer.svelte.js';

	/**
	 * The frame every chart shares: a figure with a caption for screen readers, an SVG that
	 * follows the column's width at a fixed height, and room for a tooltip over it. The SVG is
	 * drawn once the width is known.
	 *
	 * With `label`, the SVG is a named group, for charts whose marks are links or can take focus.
	 * Without it, the SVG is hidden from screen readers and the caption (and the page's own text or
	 * table) says what it shows.
	 */
	let {
		caption,
		height,
		pad,
		label,
		pointer,
		width = $bindable(0),
		figure = $bindable(null),
		children,
		tooltip,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** What the chart shows, read by screen readers. */
		caption: string;
		height: number;
		pad: ChartPad;
		/** The SVG's name when its marks are links or take focus. */
		label?: string;
		/** The pointer's mark, if the chart follows the pointer. */
		pointer?: ChartPointer;
		/** The SVG's width, which follows the figure's. */
		width?: number;
		figure?: HTMLElement | null;
		/** The SVG's contents. */
		children: Snippet<[ChartPlot]>;
		/** Drawn over the SVG, inside the figure. */
		tooltip?: Snippet;
	} = $props();

	const plot = $derived<ChartPlot>({
		width,
		height,
		left: pad.left,
		right: Math.max(pad.left, width - pad.right),
		top: pad.top,
		bottom: height - pad.bottom
	});
</script>

<svelte:document onpointerdown={(event) => pointer?.pressOutside(event, figure)} />

<!-- min-w-0: as a grid item it would otherwise keep the drawn SVG's width as its smallest size,
     so the chart could never narrow after it was drawn wide. -->
<figure bind:this={figure} class="relative min-w-0" bind:clientWidth={width} {...rest}>
	<figcaption class="sr-only">{caption}</figcaption>
	{#if width > 0}
		<svg
			{width}
			{height}
			class="block overflow-visible"
			aria-hidden={label ? undefined : 'true'}
			role={label ? 'group' : undefined}
			aria-label={label}
			onpointermove={pointer?.move}
			onpointerup={pointer?.lift}
			onpointerleave={pointer?.leave}
			onpointercancel={pointer?.cancel}
			onpointerdown={pointer?.press}
		>
			{@render children(plot)}
		</svg>
	{/if}
	{@render tooltip?.()}
</figure>
