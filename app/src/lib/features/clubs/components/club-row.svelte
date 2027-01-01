<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { placeOf } from '../your-clubs-copy.js';
	import type { ClubProfile } from '../services.js';

	/** A club in a list, as a link: its name, and its place when it has one. */
	let {
		club,
		href,
		note
	}: {
		club: Pick<ClubProfile, 'name' | 'city' | 'region'>;
		/** Where the row goes, already resolved. */
		href: string;
		/** A few quiet words after the name. */
		note?: string;
	} = $props();

	const place = $derived(placeOf(club));
</script>

<li>
	<Item>
		{#snippet child({ props })}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves `href` -->
			<a {href} {...props}>
				<ItemContent class="wrap-anywhere">
					<ItemTitle>
						{club.name}
						{#if note}
							<span class="text-sm font-normal text-muted">
								<span class="sr-only">, </span>{note}
							</span>
						{/if}
					</ItemTitle>
					{#if place}<ItemDescription>{place}</ItemDescription>{/if}
				</ItemContent>
				<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
			</a>
		{/snippet}
	</Item>
</li>
