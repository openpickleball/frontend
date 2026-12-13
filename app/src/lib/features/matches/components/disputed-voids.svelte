<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import type { MatchPage, PlayerCode } from '#lib/domain/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { MatchListView } from '../list-view.svelte.js';
	import PagedMatchList from './paged-match-list.svelte';

	/**
	 * A section of voided matches whose void is disputed: the player's on Matches, and those a
	 * member may settle in the organizer area. It is there only when it has a match or did not
	 * load, since most players and members never have one. The backend decides what the list holds.
	 */
	let {
		you,
		title,
		text,
		fetch
	}: {
		you: PlayerCode;
		title: string;
		/** One line under the title, about the matches listed. */
		text: string;
		/** One page of the list. */
		fetch: (offset: number) => Promise<MatchPage>;
	} = $props();

	const view = new MatchListView(matchCache, (_, offset) => fetch(offset));
	onDestroy(() => view.cancel());
	$effect(() => {
		const player = you;
		untrack(() => void view.load(player));
	});

	// The last answer decides while the next one loads, so the section doesn't come and go.
	const shown = $derived(view.count > 0 || view.errorKind !== null);
	// The line speaks of "these matches". It stays while another page loads, so it doesn't flicker.
	const introduced = $derived(view.items.length > 0 && view.status !== 'error');
</script>

{#if shown}
	<Section {title}>
		{#if introduced}
			<p class="mb-4 max-w-md text-base text-muted">{text}</p>
		{/if}
		<PagedMatchList
			{view}
			{you}
			label={title}
			loading="Loading disputed voids…"
			pages="Disputed void pages"
		/>
	</Section>
{/if}
