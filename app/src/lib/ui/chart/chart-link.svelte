<svelte:options namespace="svg" />

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	/**
	 * A link inside a chart's SVG, such as a mark that opens its match. A chart's marks are drawn
	 * in a snippet, outside the frame's `<svg>` in the source, where Svelte would make an `<a>` an
	 * HTML link that an SVG neither draws nor names. This one is always an SVG link.
	 */
	let {
		element = $bindable(),
		children,
		...rest
	}: Omit<HTMLAnchorAttributes, 'children'> & {
		href: string;
		/** The link element, to move focus to. Svelte types an SVG `<a>` as an HTML one. */
		element?: HTMLAnchorElement | null | undefined;
		children: Snippet;
	} = $props();
</script>

<!-- A plain <a> whose only child is a render tag compiles as an HTML link even here (Svelte
     5.61), so the element is made in the SVG namespace this way. -->
<svelte:element this={'a'} bind:this={element} {...rest}>{@render children()}</svelte:element>
