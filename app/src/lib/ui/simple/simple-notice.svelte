<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children }: { title?: string; children?: Snippet } = $props();
</script>

<!-- A note in Simple view: a thick rule on the left, no outline, because only tappable things have one. -->
<div class="grid gap-2 wrap-anywhere border-l-6 border-secondary py-1 pl-5">
	{#if title}<p class="font-semibold">{title}</p>{/if}
	{@render children?.()}
</div>
