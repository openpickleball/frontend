<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';

	/** Text that opens under its title: a native `<details>`, closed at first. */
	let {
		title,
		about,
		children
	}: {
		title: string;
		/** Hidden text after the title, for a title that a page uses more than once. */
		about?: string;
		children: Snippet;
	} = $props();
</script>

<details class="group/disclosure">
	<summary
		class="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-secondary [&::-webkit-details-marker]:hidden"
	>
		<ChevronDownIcon
			class="size-5 shrink-0 text-muted transition-transform group-open/disclosure:rotate-180 motion-reduce:transition-none"
			aria-hidden="true"
		/>
		{title}
		{#if about}<span class="sr-only">{about}</span>{/if}
	</summary>
	<div class="mt-2 grid gap-2">
		{@render children()}
	</div>
</details>
