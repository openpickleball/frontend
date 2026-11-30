<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { keepScroll } from '../keep-scroll.svelte.js';
	import {
		MATCH_FILTERS,
		emptyTitle,
		fetcherFor,
		filterLabel,
		matchesQuery,
		type MatchFilter
	} from '../filter.js';
	import { rangeLabel } from '../format.js';
	import { MatchListView } from '../list-view.svelte.js';
	import { needsYou } from '../needs-you.svelte.js';
	import { PAGE_SIZE, listMyHolds } from '../services.js';
	import CodeGate from './code-gate.svelte';
	import EmptyMatches from './empty-matches.svelte';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';

	/**
	 * `page` is 1 for the newest matches, 2 for the next 20, and so on. `show` is the filter, from
	 * `?show=` in the address, and paging stays within it. The paging range ("1–20 of 26") gives
	 * the count, so the page has no count line of its own.
	 */
	let { page = 1, show = 'all' }: { page?: number; show?: MatchFilter } = $props();

	// One list per filter, each from its own backend list. Switching filters keeps this component, so
	// each list keeps its own late-answer guard.
	const views = Object.fromEntries(
		MATCH_FILTERS.map(({ value }) => [value, new MatchListView(matchCache, fetcherFor(value))])
	) as Record<MatchFilter, MatchListView>;
	const view = $derived(views[show]);
	onDestroy(() => Object.values(views).forEach((list) => list.cancel()));
	// Back on Matches, the page is back where the player left it once the list has loaded.
	keepScroll('matches', () => view.status !== 'loading');

	$effect(() => {
		const code = myCode.code;
		const offset = (page - 1) * PAGE_SIZE;
		const list = view;
		if (myCode.status === 'ready' && code) untrack(() => void list.load(code, offset));
	});

	// The rows say when a match is on hold, which only the holds list knows. One large page covers
	// almost every player. The rows just leave the hold tag out when it fails.
	$effect(() => {
		if (myCode.status === 'ready' && myCode.code) {
			untrack(() => void listMyHolds(0, { limit: 100 }).catch(() => {}));
		}
	});

	function pageHref(target: number, filter: MatchFilter = show): string {
		return `${resolve(ROUTES.matches)}${matchesQuery(filter, target)}`;
	}

	// The checked pill. It follows the address, and moves at once when a pill is chosen, before
	// the navigation lands.
	let chosen = $derived<string>(show);

	// The filter changes the address, so a reload or a shared link keeps it. It starts again at
	// the first page of the new list. The page stays, so focus stays on the chosen pill.
	function choose(value: string) {
		chosen = value;
		const filter = value as MatchFilter;
		// The path is resolve(ROUTES.matches). Only the query is added, which resolve() doesn't take.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- see the line above
		void goto(`${resolve(ROUTES.matches)}${matchesQuery(filter)}`, { reset: false });
	}

	// The Needs you pill carries its count, the same list and number as the nav badge, which the
	// layout loads. Like the badge, it shows from 1, and not while the list has failed.
	const needsCount = $derived(needsYou.status === 'error' ? 0 : needsYou.count);
	const pills = $derived(
		MATCH_FILTERS.map((option) =>
			option.value === 'needs-you' && needsCount > 0 ? { ...option, count: needsCount } : option
		)
	);

	// The title changes with the page, so a screen reader hears that a new page loaded. The total is
	// known once a page with matches has loaded. A page past the end has no matches, so it never
	// reads "page 99 of 2".
	const totalPages = $derived(
		view.status === 'ready' && view.items.length > 0 ? Math.ceil(view.count / PAGE_SIZE) : null
	);
	const pastTheEnd = $derived(view.status === 'ready' && view.count > 0 && view.items.length === 0);
	const titleStart = $derived(show === 'all' ? 'Matches' : `Matches, ${filterLabel(show)}`);
	const title = $derived(
		pastTheEnd
			? `${titleStart}, no matches on this page · OPEN Pickleball`
			: totalPages === null
				? `${titleStart}, page ${page} · OPEN Pickleball`
				: `${titleStart}, page ${page} of ${totalPages} · OPEN Pickleball`
	);

	const hasNewer = $derived(view.offset > 0);
	const hasOlder = $derived(view.offset + view.items.length < view.count);
	const newerPage = $derived(Math.floor(view.offset / PAGE_SIZE));
	const olderPage = $derived(Math.floor(view.offset / PAGE_SIZE) + 2);
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<h1 class="page-title">Matches</h1>

<CodeGate>
	{#snippet children(you)}
		<div class="mt-4">
			<!-- Seven pills don't fit one row on a phone, so they wrap. A smaller radius than the
			     pill's suits a track of two rows. -->
			<Segmented
				name="show"
				label="Show"
				options={pills}
				bind:value={() => chosen, choose}
				class="flex-wrap rounded-3xl"
			/>
		</div>

		{#if view.status === 'error'}
			<div class="mt-8">
				<LoadError kind={view.errorKind} onretry={() => view.load(you, (page - 1) * PAGE_SIZE)} />
			</div>
		{:else if view.status === 'loading'}
			<LoadingState label="Loading your matches…" variant="list" class="mt-8" />
		{:else if view.count === 0 && show !== 'all'}
			<Empty class="mt-8">
				<EmptyHeader>
					<EmptyTitle>{emptyTitle(show)}</EmptyTitle>
				</EmptyHeader>
				<EmptyContent>
					<Button href={pageHref(1, 'all')} variant="outline">See all matches</Button>
				</EmptyContent>
			</Empty>
		{:else if view.count === 0}
			<EmptyMatches />
		{:else if view.items.length === 0}
			<!-- A page number past the end, such as an old link. -->
			<Empty class="mt-8">
				<EmptyHeader>
					<EmptyTitle>There are no matches on this page</EmptyTitle>
				</EmptyHeader>
				<EmptyContent>
					<Button href={pageHref(1)} variant="outline">Back to the newest</Button>
				</EmptyContent>
			</Empty>
		{:else}
			<section
				class="mt-8"
				aria-label="Page {Math.floor(view.offset / PAGE_SIZE) + 1} of {Math.ceil(
					view.count / PAGE_SIZE
				)}"
			>
				<MatchList
					matches={view.matches}
					{you}
					label={show === 'all' ? 'Your matches' : `Your matches, ${filterLabel(show)}`}
				/>
				<nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Pages">
					<span class="text-base text-muted" data-testid="range">
						{rangeLabel(view.offset, view.items.length, view.count)}
					</span>
					<div class="flex gap-2">
						<Button variant="outline" size="sm" href={pageHref(newerPage)} disabled={!hasNewer}>
							Newer
						</Button>
						<Button variant="outline" size="sm" href={pageHref(olderPage)} disabled={!hasOlder}>
							Older
						</Button>
					</div>
				</nav>
			</section>
		{/if}
	{/snippet}
</CodeGate>
