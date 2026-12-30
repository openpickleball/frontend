<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { tick } from 'svelte';
	import { NeutralMatchRow, feedRowId } from '#lib/features/matches/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { ClubMatches } from '../club-matches.svelte.js';
	import {
		MATCHES_EMPTY,
		MATCHES_LABEL,
		MATCHES_LOADING,
		MATCHES_RULE,
		MATCHES_TITLE,
		MORE_MATCHES_FAILED,
		SHOW_MORE,
		TRY_AGAIN
	} from '../copy.js';

	/**
	 * The matches played at a club, as the backend sends them. It sorts, counts and filters nothing. It
	 * says which matches are listed, and never says or hints that one was left out of this list. A row
	 * is no link, because only a match's players can open its page. The page owns `list`, which it also
	 * keeps for Back.
	 */
	let { list }: { list: ClubMatches } = $props();

	let section = $state<HTMLElement | null>(null);
	let retrying = $state(false);
	const busy = $derived(list.moreStatus === 'loading');

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const first = await list.more();
		await tick();
		if (first !== null) document.getElementById(feedRowId(list.items[first].code))?.focus();
		// The list ended between two reads and the button is gone: keep focus in the section.
		else if (document.activeElement === document.body) section?.focus();
	}

	async function retry() {
		if (retrying) return;
		retrying = true;
		await list.retry();
		retrying = false;
		await tick();
		// The button went with the failure.
		if (document.activeElement === document.body) section?.focus();
	}
</script>

<Section
	title={MATCHES_TITLE}
	bind:ref={section}
	tabindex={-1}
	class="wrap-anywhere outline-none"
	data-testid="club-matches"
>
	<p class="max-w-md text-muted">{MATCHES_RULE}</p>

	<div class="mt-4">
		{#if list.status === 'loading'}
			<LoadingState label={MATCHES_LOADING} variant="list" rows={2} />
		{:else if list.status === 'error'}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{list.message}</AlertTitle>
				<AlertAction>
					<Button
						variant="outline"
						size="sm"
						aria-disabled={retrying}
						aria-busy={retrying}
						onclick={() => void retry()}
					>
						{TRY_AGAIN}
					</Button>
				</AlertAction>
			</Alert>
		{:else if list.items.length === 0}
			<p class="max-w-md text-muted">{MATCHES_EMPTY}</p>
		{:else}
			<ItemGroup aria-label={MATCHES_LABEL}>
				{#each list.items as match (match.code)}
					<li><NeutralMatchRow {match} /></li>
				{/each}
			</ItemGroup>
			{#if list.moreStatus === 'error'}
				<Alert variant="destructive" class="mt-4">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{MORE_MATCHES_FAILED}</AlertTitle>
					<AlertDescription>{list.moreMessage}</AlertDescription>
				</Alert>
			{/if}
			{#if list.hasMore}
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
			{/if}
		{/if}
	</div>
</Section>
