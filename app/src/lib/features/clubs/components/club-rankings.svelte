<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { tick } from 'svelte';
	import { FormatPicker, PlayerRow, type FormatPick } from '#lib/features/players/index.js';
	import { RANKING_DEPTH } from '#lib/features/rankings/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { ClubRankings } from '../club-rankings.svelte.js';
	import {
		MORE_RANKED_FAILED,
		RANKINGS_DEPTH_NOTE,
		RANKINGS_LOADING,
		RANKINGS_TITLE,
		SHOW_MORE,
		TRY_AGAIN,
		rankingsEmpty,
		rankingsLabel,
		rankingsLoadFailed
	} from '../copy.js';

	/**
	 * A club's members by rating, in Doubles or Singles, as the backend sends them. It ranks, sorts,
	 * counts and filters nothing, and never says or hints that somebody is missing. The page owns
	 * `rankings`, which it also keeps for Back, and has them follow `pick`.
	 */
	let {
		rankings,
		pick,
		ownCode
	}: {
		rankings: ClubRankings;
		pick: FormatPick;
		/** The player's own OPEN Code, for "You". Null when it isn't known. */
		ownCode: string | null;
	} = $props();

	const uid = $props.id();
	const rowId = (index: number) => `${uid}-row-${index}`;

	let section = $state<HTMLElement | null>(null);
	const feed = $derived(rankings.feed);
	const busy = $derived(feed.moreStatus === 'loading' || feed.refreshing);

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const asked = feed;
		const first = await asked.more();
		// The player went on to the other format, whose rows have the same ids.
		if (first === 'dropped' || asked !== rankings.feed) return;
		await tick();
		if (first !== null) document.getElementById(rowId(first))?.focus();
		// The list ended between two reads and the button is gone: keep focus in the section.
		else if (document.activeElement === document.body) section?.focus();
	}

	async function retry() {
		if (!(await feed.retry())) return;
		await tick();
		// The button went with the failure.
		if (document.activeElement === document.body) section?.focus();
	}
</script>

<Section
	title={RANKINGS_TITLE}
	bind:ref={section}
	tabindex={-1}
	class="wrap-anywhere outline-none"
	data-testid="club-rankings"
>
	{#snippet tag()}
		{#if feed.demonstration && feed.entries.length > 0}<DemonstrationBadge />{/if}
	{/snippet}
	<FormatPicker {pick} class="mt-0" />

	<div class="mt-4">
		{#if feed.status === 'error' && feed.error}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{rankingsLoadFailed(feed.error)}</AlertTitle>
				<AlertAction>
					<Button variant="outline" size="sm" onclick={() => void retry()}>{TRY_AGAIN}</Button>
				</AlertAction>
			</Alert>
		{:else if feed.status !== 'ready'}
			<!-- Two rows: with more, the members jump up too far when nobody is ranked, and with fewer they
				are pushed down too far by a full page. -->
			<LoadingState label={RANKINGS_LOADING} variant="list" rows={2} />
		{:else if feed.entries.length === 0}
			<p role="status" class="max-w-md text-muted">{rankingsEmpty(rankings.format)}</p>
		{:else}
			<ItemGroup aria-label={rankingsLabel(rankings.format)} aria-busy={feed.refreshing}>
				<!-- Keyed by place in the list: a player repeated across two pages shows twice. -->
				{#each feed.entries as entry, index (index)}
					<PlayerRow
						id={rowId(index)}
						code={entry.code}
						name={entry.displayName}
						you={entry.code === ownCode}
						rank={entry.rank}
						ratings={[{ value: entry.rating, reliabilityLevel: entry.reliabilityLevel }]}
					/>
				{/each}
			</ItemGroup>
			{#if feed.moreStatus === 'error' && feed.moreError}
				<Alert variant="destructive" class="mt-4">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{MORE_RANKED_FAILED}</AlertTitle>
					<AlertDescription>{rankingsLoadFailed(feed.moreError)}</AlertDescription>
				</Alert>
			{/if}
			{#if feed.hasMore}
				<Button
					variant="outline"
					size="sm"
					class="mt-4"
					aria-disabled={busy}
					aria-busy={busy}
					onclick={() => {
						if (!busy) void more();
					}}
				>
					{SHOW_MORE}
				</Button>
			{:else if feed.entries.length >= RANKING_DEPTH}
				<p class="mt-4 max-w-md text-muted">{RANKINGS_DEPTH_NOTE}</p>
			{/if}
		{/if}
	</div>
</Section>
