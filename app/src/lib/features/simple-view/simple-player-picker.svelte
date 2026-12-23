<script lang="ts">
	import { onDestroy } from 'svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CheckIcon from '@lucide/svelte/icons/check';
	import UserIcon from '@lucide/svelte/icons/user';
	import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
	import {
		PlayerSearch,
		SimpleInvite,
		looksLikeCode,
		type PlayerHit,
		type SearchFn,
		type SearchResult
	} from '#lib/features/find-players/index.js';
	import { RECORD_SEARCH_MESSAGES, SEARCH_DELAY } from '#lib/features/record-match/index.js';
	import { SimpleButton, SimplePage, SimpleTextField } from '#lib/ui/simple/index.js';

	let {
		title,
		exclude,
		invite,
		search,
		lookup,
		onpick,
		onusecode,
		onback
	}: {
		/** The page's title, which names the slot, such as "Choose your partner". */
		title: string;
		/** Codes already in the match, left out of the results. */
		exclude: readonly string[];
		/** What to say with the invite for a friend when nobody has the name (`INVITE_HELP`). */
		invite: string;
		search: SearchFn;
		lookup: (code: PlayerCode) => Promise<SearchResult>;
		/** A player was picked. Returns what is wrong, or null once the slot has them. */
		onpick: (hit: PlayerHit) => string | null;
		/** A whole code is used as typed. Returns what is wrong, or null once the slot has it. */
		onusecode: (text: string) => string | null;
		onback: () => void;
	} = $props();

	let text = $state('');
	let error = $state<string | null>(null);
	let field = $state<HTMLInputElement | null>(null);

	// The same name search as the record form's slots, which also looks up a whole OPEN code.
	// svelte-ignore state_referenced_locally
	const finder = new PlayerSearch({
		search,
		delay: SEARCH_DELAY,
		messages: RECORD_SEARCH_MESSAGES,
		code: {
			looksLike: looksLikeCode,
			lookup,
			partial: 'Type the whole OPEN Code, like P-XXXX-XXXX.',
			notFound: "We couldn't find a player with this code. If it is right, you can still use it."
		}
	});
	onDestroy(() => finder.clear());

	const hits = $derived(finder.items.filter((hit) => !exclude.includes(hit.code)));
	const whole = $derived(parsePlayerCode(text.trim()));
	// A code can always be used, even when it can't be looked up: the backend decides.
	const usable = $derived(whole.ok && !hits.some((hit) => whole.ok && hit.code === whole.value));
	const status = $derived.by(() => {
		if (finder.pending) return 'Searching…';
		if (finder.message) return finder.message;
		if (finder.status !== 'results') return '';
		return hits.length === 1 ? '1 player found.' : `${hits.length} players found.`;
	});
	const place = (hit: PlayerHit) => [hit.city, hit.region].filter(Boolean).join(', ');

	function refused(message: string | null) {
		if (message === null) return;
		error = message;
		field?.focus();
	}
</script>

<!-- "Someone else" for one player slot of Simple view's record form (frontend#761). -->
<SimplePage {title}>
	<p>Type part of their name, or their OPEN Code.</p>
	<SimpleTextField
		label="Name or OPEN Code"
		autocomplete="off"
		autocapitalize="off"
		spellcheck={false}
		bind:ref={field}
		bind:value={
			() => text,
			(value) => {
				text = value;
				error = null;
				finder.query(value);
			}
		}
		error={error ?? undefined}
	/>
	<!-- Always in the page, so a screen reader hears it. Out of the flow while there is nothing to
		say, so it adds no gap. -->
	<div role="status" class={['grid gap-2 text-muted', !status && 'absolute']}>
		{#if status}<p>{status}</p>{/if}
		{#if finder.nameNotFound}<p>{invite}</p>{/if}
	</div>
	{#if finder.nameNotFound}<SimpleInvite />{/if}
	{#if hits.length > 0}
		<div class="grid gap-4">
			{#each hits as hit (hit.code)}
				<SimpleButton icon={UserIcon} onclick={() => refused(onpick(hit))}>
					{hit.name}
					{#if place(hit)}<span class="block font-normal text-muted">{place(hit)}</span>{/if}
				</SimpleButton>
			{/each}
		</div>
	{/if}
	{#if usable}
		<SimpleButton icon={CheckIcon} onclick={() => refused(onusecode(text.trim()))}>
			Use this code
		</SimpleButton>
	{/if}
	<SimpleButton icon={ArrowLeftIcon} onclick={onback}>Go back without choosing</SimpleButton>
</SimplePage>
