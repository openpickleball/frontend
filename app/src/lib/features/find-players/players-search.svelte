<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import type { PlayerCode } from '#lib/domain/index.js';
	import { FORMAT_LABELS, PLAYERS_DEMO, PlayerRow, myCode } from '#lib/features/players/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Field, FieldLabel } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { ItemGroup } from '#lib/ui/item/index.js';
	import InviteFriend from './invite-friend.svelte';
	import { INVITE_HELP } from './invite.svelte.js';
	import { lookupPlayer } from './lookup.js';
	import { PlayerSearch } from './player-search.svelte.js';
	import {
		looksLikeCode,
		searchPlayers,
		type SearchFn,
		type SearchOptions,
		type SearchResult
	} from './search.js';

	let {
		query = $bindable(''),
		ready = $bindable(false),
		search = searchPlayers,
		lookup = lookupPlayer
	}: {
		/** What is typed. The route keeps it in a snapshot, so Back to the page searches again. */
		query?: string;
		/** The answer for the text, or why there is none, is on the page. The page reports it. */
		ready?: boolean;
		/** The name search. Tests pass a stand-in. */
		search?: SearchFn;
		/** The lookup of a whole OPEN code. Tests pass a stand-in. */
		lookup?: (code: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;
	} = $props();

	const FIELD_ID = 'player-search';

	// svelte-ignore state_referenced_locally
	const finder = new PlayerSearch({
		search,
		code: {
			looksLike: looksLikeCode,
			lookup,
			partial: 'Enter the whole OPEN Code, like P-XXXX-XXXX.',
			notFound: 'No player has that OPEN Code.'
		}
	});
	onDestroy(() => finder.clear());

	// Every change of the text searches: typing, paste, autofill and voice input all send an
	// `input` event, which `bind:value` follows. So does text put back by the route's snapshot.
	$effect(() => {
		const text = query;
		untrack(() => finder.query(text));
	});

	$effect(() => {
		ready = !finder.pending && finder.status !== 'idle' && finder.status !== 'loading';
	});

	/**
	 * What the page says below the field: how many were found, or why there is nobody to show.
	 * It is the live region, so it gives a count only for a settled answer. While the next search
	 * waits, the list may already be filtered to the text, but it says "Searching…".
	 */
	const note = $derived.by(() => {
		if (finder.pending) return 'Searching…';
		switch (finder.status) {
			case 'idle':
				return '';
			case 'loading':
				return 'Searching…';
			case 'results': {
				const count = finder.items.length;
				return `${count} ${count === 1 ? 'player' : 'players'} found`;
			}
			default:
				return finder.message;
		}
	});
</script>

<p class="max-w-md text-muted">Find a player by name or OPEN Code.</p>

<form role="search" class="mt-8 max-w-md" onsubmit={(event) => event.preventDefault()}>
	<Field>
		<FieldLabel for={FIELD_ID}>Name or OPEN Code</FieldLabel>
		<Input
			id={FIELD_ID}
			type="search"
			bind:value={query}
			autocomplete="off"
			autocapitalize="words"
			spellcheck="false"
			enterkeyhint="search"
		/>
	</Field>
	<!-- Always in the page, so a screen reader hears each change of it. -->
	<div role="status" aria-live="polite" class="mt-2 grid gap-2 text-muted">
		<p>{note}</p>
		{#if finder.nameNotFound}<p>{INVITE_HELP.search}</p>{/if}
	</div>
</form>

{#if finder.nameNotFound}
	<div class="mt-4"><InviteFriend /></div>
{/if}

{#if finder.items.length > 0}
	{#if finder.items.some((hit) => hit.ratings?.some((rating) => rating.demonstration))}
		<div class="mt-8"><DemonstrationBadge text={PLAYERS_DEMO} /></div>
	{/if}
	<ItemGroup class="mt-4">
		{#each finder.items as hit (hit.code)}
			<PlayerRow
				code={hit.code}
				you={myCode.status === 'ready' && myCode.code === hit.code}
				name={hit.name}
				place={[hit.city, hit.region].filter(Boolean).join(', ')}
				ratings={(hit.ratings ?? []).map((rating) => ({
					format: FORMAT_LABELS[rating.format as keyof typeof FORMAT_LABELS],
					value: rating.value,
					reliabilityLevel: rating.reliabilityLevel
				}))}
			/>
		{/each}
	</ItemGroup>
{/if}
