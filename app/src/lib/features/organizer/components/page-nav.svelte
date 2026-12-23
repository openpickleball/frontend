<script lang="ts" generics="T">
	import { rangeLabel } from '#lib/features/matches/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import type { PagedList } from '../paged-list.svelte.js';

	/** Newer and Older under a `PagedList`, with the range it shows. Nothing when one page is all. */
	let { list, label }: { list: PagedList<T>; label: string } = $props();
</script>

{#if list.count > list.pageSize}
	<nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label={label}>
		<span
			bind:this={list.range}
			tabindex="-1"
			class="text-base text-muted outline-none focus-visible:focus-ring"
		>
			{rangeLabel(list.offset, list.items.length, list.count)}
		</span>
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" size="sm" disabled={list.offset === 0} onclick={list.newer}>
				Newer
			</Button>
			<Button
				variant="outline"
				size="sm"
				disabled={list.offset + list.items.length >= list.count}
				onclick={list.older}
			>
				Older
			</Button>
		</div>
	</nav>
{/if}
