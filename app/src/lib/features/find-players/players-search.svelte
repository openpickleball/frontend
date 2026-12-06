<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, type PlayerCode } from '#lib/domain/index.js';
	import {
		FORMAT_LABELS,
		formatRating,
		formatReliability,
		initials
	} from '#lib/features/players/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Avatar, AvatarFallback } from '#lib/ui/avatar/index.js';
	import { Field, FieldLabel } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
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
		search = searchPlayers,
		lookup = lookupPlayer,
		heading = true
	}: {
		/** False when a page around this one has the h1, such as Players. */
		heading?: boolean;
		/** What is typed. The route keeps it in a snapshot, so Back to the page searches again. */
		query?: string;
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
			partial: 'Enter the whole OPEN code, like P-XXXX-XXXX.',
			notFound: 'No player has that OPEN code.'
		}
	});
	onDestroy(() => finder.clear());

	// Every change of the text searches: typing, paste, autofill and voice input all send an
	// `input` event, which `bind:value` follows. So does text put back by the route's snapshot.
	$effect(() => {
		const text = query;
		untrack(() => finder.query(text));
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

{#if heading}
	<div class="pt-4">
		<h1 class="page-title">Players</h1>
	</div>
{/if}
<p class={['max-w-md text-muted', heading && 'mt-4']}>Find a player by name or OPEN code.</p>

<form role="search" class="mt-8 max-w-md" onsubmit={(event) => event.preventDefault()}>
	<Field>
		<FieldLabel for={FIELD_ID}>Name or OPEN code</FieldLabel>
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
	<p role="status" aria-live="polite" class="mt-2 text-muted">{note}</p>
</form>

{#if finder.items.length > 0}
	<ItemGroup class="mt-8">
		{#each finder.items as hit (hit.code)}
			<li>
				<Item>
					{#snippet child({ props })}
						<a href={resolve(ROUTES.player, { code: hit.code })} {...props}>
							<!-- The name is right next to it, so the initials say nothing more. -->
							<Avatar aria-hidden="true">
								<AvatarFallback>{initials(hit.name)}</AvatarFallback>
							</Avatar>
							<ItemContent>
								<ItemTitle>{hit.name}</ItemTitle>
								{#if hit.city || hit.region}
									<p class="text-sm text-muted">
										{[hit.city, hit.region].filter(Boolean).join(', ')}
									</p>
								{/if}
								{#if hit.ratings}
									<ul aria-label="Ratings" class="grid gap-1 text-sm text-muted">
										{#each hit.ratings as rating (rating.format)}
											<li class="flex flex-wrap items-baseline gap-x-2">
												<span class="font-medium text-secondary">
													{FORMAT_LABELS[rating.format as keyof typeof FORMAT_LABELS]}
												</span>
												<span class="text-lg font-semibold text-secondary tabular-nums">
													{formatRating(rating.value)}
												</span>
												<span>Reliability: {formatReliability(rating.reliability)}</span>
											</li>
										{/each}
									</ul>
									{#if hit.ratings.some((rating) => rating.demonstration)}
										<span><Badge variant="outline">Demonstration</Badge></span>
									{/if}
								{/if}
							</ItemContent>
							<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
						</a>
					{/snippet}
				</Item>
			</li>
		{/each}
	</ItemGroup>
{/if}
