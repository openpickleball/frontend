<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/ui/button/index.js';

	// A section's link, for `Section`'s `aside`, so every one looks alike: link text on the
	// right of the title, then an arrow. A link with its own leading icon (Insights) drops the arrow,
	// so it stays on the title's line at 320px.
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

<Button variant="link" {href}>
	{#if Icon}<Icon aria-hidden="true" />{/if}
	{@render children()}
	{#if !Icon}<ArrowRightIcon aria-hidden="true" />{/if}
</Button>
