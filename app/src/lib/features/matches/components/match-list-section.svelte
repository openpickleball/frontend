<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import type { Match, MatchPage, PlayerCode } from '#lib/domain/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { MatchListView } from '../list-view.svelte.js';
	import PagedMatchList from './paged-match-list.svelte';

	/**
	 * A section with a list of matches most players and members never have, so it is there only when
	 * it has a match or did not load: the player's disputed voids on Matches, and, in the organizer
	 * area, the disputed voids a member may settle and the held matches they may vouch for. The
	 * backend decides what the list holds.
	 */
	let {
		you,
		title,
		text,
		loading,
		pages,
		pastTheEnd,
		row,
		fetch,
		list
	}: {
		you: PlayerCode;
		title: string;
		/** One line under the title, about the matches listed. */
		text: string;
		/** Said while a page loads. */
		loading: string;
		/** Names the Newer and Older buttons' group. */
		pages: string;
		/** Said on a page past the end (see `PagedMatchList`). */
		pastTheEnd?: string;
		/** Draws each row instead of `MatchRow` with the match alone. */
		row?: Snippet<[Match]>;
		/** One page of the list. */
		fetch: (offset: number) => Promise<MatchPage>;
		/** Names the list when it didn't load (see `LoadError`). Left out, "Your matches". */
		list?: string;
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
	<Section {title} tabindex={-1} class="outline-none">
		{#if introduced}
			<p class="mb-4 max-w-md text-base text-muted">{text}</p>
		{/if}
		<PagedMatchList {view} {you} label={title} {loading} {pages} {pastTheEnd} {row} {list} />
	</Section>
{/if}
