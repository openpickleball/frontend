<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { tick } from 'svelte';
	import { PlayerRow } from '#lib/features/players/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Field, FieldLabel } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { ClubMembers } from '../club-members.svelte.js';
	import {
		MEMBERS_EMPTY,
		MEMBERS_LOADING,
		MEMBERS_SEARCH_LABEL,
		MEMBERS_TITLE,
		MORE_FAILED,
		SEARCHING,
		SHOW_MORE,
		TRY_AGAIN,
		matchCountText
	} from '../copy.js';

	/**
	 * Who plays at a club: the names the backend lists, in its order, with a search by name. It never
	 * says or hints that a member is missing. The page owns `list`, which it also keeps for Back.
	 */
	let {
		list,
		ownCode
	}: {
		list: ClubMembers;
		/** The player's own OPEN Code, for "You". Null when it isn't known. */
		ownCode: string | null;
	} = $props();

	const uid = $props.id();
	const searchId = `${uid}-search`;
	const rowId = (index: number) => `${uid}-row-${index}`;
	/** The longest text the backend takes. */
	const TEXT_MAX = 64;

	let section = $state<HTMLElement | null>(null);
	let retrying = $state(false);
	const busy = $derived(list.moreStatus === 'loading');
	/** Nothing to search in a list with nobody, or before there is a list. */
	const searchable = $derived(
		list.text !== '' || (list.status === 'ready' && list.items.length > 0)
	);
	const note = $derived.by(() => {
		if (list.pending) return SEARCHING;
		return list.found === null ? '' : matchCountText(list.found);
	});

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const first = await list.more();
		await tick();
		if (first !== null) document.getElementById(rowId(first))?.focus();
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
	title={MEMBERS_TITLE}
	bind:ref={section}
	tabindex={-1}
	class="wrap-anywhere outline-none"
	data-testid="club-members"
>
	{#if searchable}
		<Field class="max-w-md">
			<FieldLabel for={searchId}>{MEMBERS_SEARCH_LABEL}</FieldLabel>
			<Input
				id={searchId}
				type="search"
				value={list.text}
				oninput={(event) => list.query(event.currentTarget.value)}
				maxlength={TEXT_MAX}
				autocomplete="off"
				autocapitalize="words"
				spellcheck="false"
				enterkeyhint="search"
			/>
		</Field>
	{/if}
	<!-- Always here, so a screen reader hears each change of it. Out of the flow while empty. -->
	<p role="status" data-testid="members-status" class="mt-2 text-muted empty:absolute">
		{#if note}{note}{/if}
	</p>

	{#if list.status === 'loading'}
		<LoadingState label={MEMBERS_LOADING} variant="list" />
	{:else if list.status === 'error'}
		<Alert variant="destructive" class="mt-4">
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
	{:else if list.items.length > 0}
		<ItemGroup class="mt-4" aria-label={MEMBERS_TITLE} aria-busy={list.pending}>
			{#each list.items as member, index (member.code)}
				<PlayerRow
					id={rowId(index)}
					code={member.code}
					name={member.display_name}
					you={member.code === ownCode}
				/>
			{/each}
		</ItemGroup>
		{#if list.moreStatus === 'error'}
			<Alert variant="destructive" class="mt-4">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{MORE_FAILED}</AlertTitle>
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
	{:else if list.found === null}
		<p class="max-w-md text-muted">{MEMBERS_EMPTY}</p>
	{/if}
</Section>
