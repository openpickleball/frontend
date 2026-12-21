<script lang="ts">
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import type { Snippet } from 'svelte';
	import SimplePage from './simple-page.svelte';

	let {
		title,
		children,
		actions
	}: {
		title: string;
		/** What happened, in plain words. */
		children?: Snippet;
		/** The next step only. The layout's "Back to Home" is already at the top. */
		actions?: Snippet;
	} = $props();
</script>

<!-- A finished task in Simple view: a large check, the title, what happened, then the next step. -->
<div class="grid gap-4">
	<CircleCheckIcon class="mt-4 size-16 text-confirmed" aria-hidden="true" />
	<SimplePage {title}>
		{@render children?.()}
		{#if actions}<div class="grid gap-4">{@render actions()}</div>{/if}
	</SimplePage>
</div>
