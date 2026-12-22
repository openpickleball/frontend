<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/ui/button/index.js';

	// A section's link, for `Section`'s `aside`, so every one looks alike: link text on the
	// right of the title, then an arrow. A link may have its own leading icon (Insights) before the
	// text. The arrow always shows. It wraps, so large text never widens the page (frontend#829).
	let {
		href,
		icon: Icon,
		children
	}: {
		href: string;
		/** A leading icon, such as the Insights lightbulb. */
		icon?: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		children: Snippet;
	} = $props();
</script>

<Button variant="link" {href} class="text-left whitespace-normal">
	{#if Icon}<Icon aria-hidden="true" />{/if}
	{@render children()}
	<ArrowRightIcon aria-hidden="true" />
</Button>
