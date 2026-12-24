<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import type { Snippet } from 'svelte';
	import SimplePage from './simple-page.svelte';

	let {
		title,
		thanks = null,
		attention = false,
		children,
		actions
	}: {
		title: string;
		/** The task is not finished: an alert mark in place of the check. */
		attention?: boolean;
		/**
		 * One line right under the title, read with it. Not a live region: focus goes to the title as
		 * the page opens, and a live region would talk over it.
		 */
		thanks?: string | null;
		/** What happened, in plain words. */
		children?: Snippet;
		/** The next step only. The layout's "Back to Home" is already at the top. */
		actions?: Snippet;
	} = $props();

	const id = $props.id();
</script>

<!-- A finished task in Simple view: a large check, the title, what happened, then the next step. -->
<div class="grid gap-4">
	{#if attention}
		<CircleAlertIcon class="mt-4 size-16 text-secondary" aria-hidden="true" />
	{:else}
		<CircleCheckIcon class="mt-4 size-16 text-confirmed" aria-hidden="true" />
	{/if}
	<SimplePage {title} describedby={thanks ? `${id}-thanks` : undefined}>
		{#if thanks}<p id="{id}-thanks">{thanks}</p>{/if}
		{@render children?.()}
		{#if actions}<div class="grid gap-4">{@render actions()}</div>{/if}
	</SimplePage>
</div>
