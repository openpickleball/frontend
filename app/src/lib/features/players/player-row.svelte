<script lang="ts" module>
	export type PlayerRowRating = {
		/** The format's name. Left out when the list is already in one format. */
		format?: string;
		value: number;
		reliability: number;
		/** The rating can still change a lot, so the row says so. */
		provisional?: boolean;
	};
</script>

<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Avatar, AvatarFallback } from '#lib/ui/avatar/index.js';
	import { Item, ItemActions, ItemContent, ItemTitle } from '#lib/ui/item/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { formatRating } from './ratings.js';
	import { initials } from './player-profile.svelte.js';

	let {
		code,
		name,
		rank,
		place,
		ratings = [],
		note,
		id
	}: {
		code: string;
		name: string;
		/** The place in a ranking. Left out in lists that are not ranked. */
		rank?: number;
		/** City and region, to tell players with the same name apart. */
		place?: string;
		ratings?: PlayerRowRating[];
		/** A line under the ratings, such as where a figure comes from. */
		note?: string;
		id?: string;
	} = $props();
</script>

<li>
	<Item>
		{#snippet child({ props })}
			<a {id} href={resolve(ROUTES.player, { code })} {...props}>
				{#if rank !== undefined}
					<!-- The rank stands where the avatar does, so a 320px row keeps room for the meter. -->
					<span
						class="w-10 shrink-0 text-right text-lg font-semibold tabular-nums"
						data-testid="rank"
					>
						{rank}
					</span>
				{:else}
					<Avatar aria-hidden="true">
						<AvatarFallback>{initials(name)}</AvatarFallback>
					</Avatar>
				{/if}
				<ItemContent>
					<ItemTitle>{name}</ItemTitle>
					{#if place}
						<p class="text-sm text-muted">{place}</p>
					{/if}
					{#each ratings as rating, index (index)}
						<span class="flex flex-wrap items-center gap-x-3 gap-y-1">
							{#if rating.format}
								<span class="text-sm font-medium text-secondary">{rating.format}</span>
							{/if}
							<span class="text-lg font-semibold text-secondary tabular-nums">
								{formatRating(rating.value)}
							</span>
							<ReliabilityMeter value={rating.reliability} />
							{#if rating.provisional}
								<span class="text-sm text-muted">May still change</span>
							{/if}
						</span>
					{/each}
					{#if note}
						<span class="text-sm text-muted">{note}</span>
					{/if}
				</ItemContent>
				<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
			</a>
		{/snippet}
	</Item>
</li>
