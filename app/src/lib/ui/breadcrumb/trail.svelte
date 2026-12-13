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
</script>

<div class="pt-4">
	<Breadcrumb aria-label="Breadcrumb" class="mt-2">
		<BreadcrumbList class="gap-x-1 gap-y-0 text-base text-muted">
			{#each items as item, index (index)}
				<!-- The chevron belongs to the step before it, in the same item, so a wrapped trail never
				     starts a line with one: "Players ›", then "Long Name ›", then "Insights ›". -->
				<BreadcrumbItem class="min-w-0 max-w-full items-end gap-0">
					{#if item.loading}
						<!-- The same height as a link, so the page does not move when the name arrives. -->
						<span class="inline-flex min-h-10 items-center" aria-hidden="true">
							<Skeleton class="h-5 w-24" />
						</span>
					{:else if index === last}
						<BreadcrumbPage class="min-h-10 py-2 font-semibold wrap-anywhere text-secondary">
							{item.label}
						</BreadcrumbPage>
					{:else}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- every href is resolved by the page that builds the trail -->
						<a
							href={item.href}
							class="inline-flex min-h-10 min-w-0 items-center rounded-sm wrap-anywhere underline-offset-4 hover:text-secondary hover:underline focus-visible:focus-ring"
						>
							{item.label}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{/if}
					{#if index < last}
						<span
							class="inline-flex min-h-10 shrink-0 items-center pl-1"
							aria-hidden="true"
							data-separator
						>
							<ChevronRightIcon class="size-4" />
						</span>
					{/if}
				</BreadcrumbItem>
			{/each}
		</BreadcrumbList>
	</Breadcrumb>
</div>
