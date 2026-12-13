<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { Skeleton } from '#lib/ui/skeleton/index.js';
	import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage } from './index.js';
	import type { TrailItem } from './trail.js';

	/**
	 * A page's breadcrumb trail (frontend#618), built from the fixed parent tree and never from
	 * where the player came from. Every step shows at every width and a long trail wraps onto a
	 * second line. The last item names the page and is not a link.
	 */
	let { items }: { items: readonly TrailItem[] } = $props();

	const last = $derived(items.length - 1);

	/**
	 * Splits a label before its last word (a space or a hyphen ends a word), so that word and the
	 * chevron can stay together on one line.
	 */
	function split(label: string): [string, string] {
		const cut = Math.max(label.lastIndexOf(' '), label.lastIndexOf('-')) + 1;
		return [label.slice(0, cut), label.slice(cut)];
	}
</script>

<div class="pt-4">
	<Breadcrumb aria-label="Breadcrumb" class="mt-2">
		<!-- Inline flow, so a chevron follows the last word of its step wherever the line breaks, and a
		     wrapped line never starts with one. leading-10 and py-3 keep each line 40px tall. -->
		<BreadcrumbList class="block text-base leading-10 text-muted">
			{#each items as item, index (index)}
				<BreadcrumbItem class="mr-1.5 inline">
					{#if item.loading}
						<!-- The same height as a link, so the page does not move when the name arrives. -->
						<Skeleton class="inline-block h-5 w-24 align-middle" aria-hidden="true" />
					{:else if index === last}
						<BreadcrumbPage class="font-semibold wrap-anywhere text-secondary">
							{item.label}
						</BreadcrumbPage>
					{:else}
						{@const [head, tail] = split(item.label)}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- every href is resolved by the page that builds the trail -->
						<!-- prettier-ignore -->
						<a href={item.href} class="rounded-sm py-3 underline-offset-4 hover:text-secondary hover:underline focus-visible:focus-ring">{head}<span class="whitespace-nowrap">{tail}<ChevronRightIcon class="ml-0.5 inline-block size-4 align-text-bottom" aria-hidden="true" data-separator /></span></a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{/if}
					{#if index < last && item.loading}
						<ChevronRightIcon
							class="ml-0.5 inline-block size-4 align-text-bottom"
							aria-hidden="true"
							data-separator
						/>
					{/if}
				</BreadcrumbItem>
			{/each}
		</BreadcrumbList>
	</Breadcrumb>
</div>
