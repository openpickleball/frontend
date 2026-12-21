<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/ui/button/index.js';
	import { NEW_TAB } from '#lib/ui/legal.js';

	/**
	 * "How this works" under a chart (frontend#787), styled like `SectionLink`. An outside
	 * `https://` address opens in a new tab and says so to a screen reader; an app path does not.
	 * The caller resolves an app path. It wraps, so large text never widens the chart's column.
	 */
	let { href }: { href: string } = $props();

	const outside = $derived(href.startsWith('https://'));
</script>

<div>
	{#if outside}
		<Button variant="link" {href} target="_blank" rel="noopener" class="whitespace-normal">
			How this works<span class="sr-only">{NEW_TAB}</span>
			<ArrowRightIcon aria-hidden="true" />
		</Button>
	{:else}
		<Button variant="link" {href} class="whitespace-normal">
			How this works
			<ArrowRightIcon aria-hidden="true" />
		</Button>
	{/if}
</div>
