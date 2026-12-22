<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Match, PlayerCode } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { rangeLabel } from '../format.js';
	import type { MatchListView } from '../list-view.svelte.js';
	import { PAGE_SIZE } from '../services.js';
	import { BACK_TO_NEWEST, DISPUTES_PAST_THE_END } from '../settle.js';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';

	/**
	 * One section's list of matches, 20 at a time: the organizer's disputes, disputed voids and held
	 * matches, and the player's disputed voids. Each row opens its match. The page is in-page state, since
	 * `?page=` is the list above's. The owner makes the view and its first load.
	 */
	let {
		view,
		you,
		label,
		loading,
		pages,
		pastTheEnd = DISPUTES_PAST_THE_END,
		row,
		empty,
		list
	}: {
		view: MatchListView;
		you: PlayerCode;
		/** Names the list. */
		label: string;
		/** Said while a page loads. */
		loading: string;
		/** Names the Newer and Older buttons' group. */
		pages: string;
		/** Said on a page past the end: a match on an earlier page left the list meanwhile. */
		pastTheEnd?: string;
		/** Draws each row instead of `MatchRow` with the match alone. */
		row?: Snippet<[Match]>;
		/** Shown when there are none. A section that hides then has none to show. */
		empty?: Snippet;
		/** Names the list when it didn't load (see `LoadError`). Left out, "Your matches". */
		list?: string;
	} = $props();

	const hasNewer = $derived(view.offset > 0);
	const hasOlder = $derived(view.offset + view.items.length < view.count);
</script>

{#if view.status === 'error'}
	<LoadError kind={view.errorKind} onretry={() => view.load(you, view.offset)} {list} />
{:else if view.status === 'loading'}
	<LoadingState label={loading} variant="line" />
{:else if view.count === 0}
	{@render empty?.()}
{:else if view.items.length === 0}
	<Empty>
		<EmptyHeader>
			<EmptyTitle>{pastTheEnd}</EmptyTitle>
		</EmptyHeader>
		<EmptyContent>
			<Button variant="outline" onclick={() => view.load(you, 0)}>{BACK_TO_NEWEST}</Button>
		</EmptyContent>
	</Empty>
{:else}
	{#if row}
		<MatchList matches={view.matches} {row} {label} underTitle />
	{:else}
		<MatchList matches={view.matches} {you} {label} underTitle />
	{/if}
	{#if view.count > PAGE_SIZE}
		<nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label={pages}>
			<span class="text-base text-muted">
				{rangeLabel(view.offset, view.items.length, view.count)}
			</span>
			<div class="flex flex-wrap gap-2">
				<Button
					variant="outline"
					size="sm"
					disabled={!hasNewer}
					onclick={() => view.load(you, Math.max(0, view.offset - PAGE_SIZE))}
				>
					Newer
				</Button>
				<Button
					variant="outline"
					size="sm"
					disabled={!hasOlder}
					onclick={() => view.load(you, view.offset + PAGE_SIZE)}
				>
					Older
				</Button>
			</div>
		</nav>
	{/if}
{/if}
