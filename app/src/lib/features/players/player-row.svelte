<script lang="ts" module>
	export type PlayerRowRating = {
		/** The format's name. Left out when the list is already in one format. */
		format?: string;
		value: number;
		/** The backend's `reliability_level`. */
		reliabilityLevel: ReliabilityLevel;
	};
</script>

<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Avatar, AvatarFallback } from '#lib/ui/avatar/index.js';
	import { Item, ItemActions, ItemContent, ItemTitle } from '#lib/ui/item/index.js';
	import { ReliabilityMeter, type ReliabilityLevel } from '#lib/ui/reliability-meter/index.js';
	import { hintPlayerName } from './name-hint.js';
	import { formatRating } from './ratings.js';
	import type { WinLossRecord } from './types.js';
	import { initials } from './player-profile.svelte.js';

	let {
		code,
		name,
		href,
		record,
		rank,
		place,
		ratings = [],
		note,
		you = false,
		id
	}: {
		/** The player's code. Null for a "Deleted player" or "Inactive player" item, which has no profile: no link. */
		code: string | null;
		name: string;
		/** Where the row leads, as `resolve` gives it. The player's profile without it. */
		href?: string;
		/** Played, won and lost with this player, as the backend sent them. */
		record?: WinLossRecord;
		/** The place in a ranking. Left out in lists that are not ranked. */
		rank?: number;
		/** City and region, to tell players with the same name apart. */
		place?: string;
		ratings?: PlayerRowRating[];
		/** A line where a rating would be, such as "No Doubles rating yet". */
		note?: string;
		/** This is the signed-in player's own row. */
		you?: boolean;
		id?: string;
	} = $props();
</script>

{#snippet content()}
	{#if rank !== undefined}
		<!-- The rank stands where the avatar does, so a 320px row keeps room for the meter. -->
		<span
			class="w-10 shrink-0 text-right text-lg font-semibold tabular-nums @max-3xs:w-full @max-3xs:text-left"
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
		<ItemTitle>
			{name}
			{#if you}
				<!-- Quiet: small muted text that follows the name, so the rating stays the loudest figure. -->
				<span class="text-sm font-normal text-muted" data-testid="you-marker">
					<span class="sr-only">, </span>You
				</span>
			{/if}
		</ItemTitle>
		{#if place}
			<p class="text-sm text-muted">{place}</p>
		{/if}
		{#each ratings as rating, index (index)}
			<!-- gap-x-2 keeps "Doubles", its rating and the widest mark on one line at 320px. -->
			<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
				{#if rating.format}
					<span class="text-sm font-medium text-secondary">{rating.format}</span>
				{/if}
				<span class="text-lg font-semibold text-secondary tabular-nums">
					{formatRating(rating.value)}
				</span>
				<ReliabilityMeter level={rating.reliabilityLevel} />
			</span>
		{/each}
		{#if note}
			<p class="text-sm text-muted">{note}</p>
		{/if}
		{#if record}
			<span
				class="flex flex-wrap gap-x-2 text-sm text-secondary tabular-nums"
				data-testid="record-line"
			>
				<span class="whitespace-nowrap">
					<span class="text-muted">Played</span>
					{record.matchesPlayed}
				</span>
				<span class="whitespace-nowrap"><span class="text-muted">Won</span> {record.wins}</span>
				<span class="whitespace-nowrap"><span class="text-muted">Lost</span> {record.losses}</span>
			</span>
		{/if}
	</ItemContent>
	{#if code}<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>{/if}
{/snippet}

<!-- With large text on a phone the rank goes above the player, who then has room for the rating
     (frontend#862). -->
<li class="@container">
	<Item class="@max-3xs:flex-wrap @max-3xs:gap-y-1">
		{#snippet child({ props })}
			{#if code}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
				<a
					{id}
					href={href ?? resolve(ROUTES.player, { code })}
					{...props}
					onclick={() => hintPlayerName(code, name)}
				>
					{@render content()}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{:else}
				<div {id} tabindex="-1" {...props}>
					{@render content()}
				</div>
			{/if}
		{/snippet}
	</Item>
</li>
