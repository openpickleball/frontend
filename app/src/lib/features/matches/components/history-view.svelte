<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { ToggleGroup, ToggleGroupItem } from '#lib/ui/toggle-group/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { keepScroll } from '../keep-scroll.svelte.js';
	import {
		MATCH_FILTERS,
		STATE_FILTERS,
		fetcherFor,
		filterLabel,
		matchesQuery,
		statesLabel,
		type MatchFilter,
		type StateFilter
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
	 * `page` is 1 for the newest matches, 2 for the next 20, and so on. `show` is the list, All
	 * matches or Needs you, and `states` the status chips that are on under All matches, both from
	 * `?show=` in the address. Paging stays within them. The paging range ("1–20 of 26") gives the
	 * count, so the page has no count line of its own.
	 */
	let {
		page = 1,
		show = 'all',
		states = []
	}: { page?: number; show?: MatchFilter; states?: StateFilter[] } = $props();

	// One list per Show option. Switching keeps this component, so each list keeps its own
	// late-answer guard. All matches reads the chips at each fetch, so a newer choice of chips wins
	// over an older answer.
	const views: Record<MatchFilter, MatchListView> = {
		all: new MatchListView(
			matchCache,
			fetcherFor('all', () => states)
		),
		'needs-you': new MatchListView(matchCache, fetcherFor('needs-you'))
	};
	const view = $derived(views[show]);
	onDestroy(() => Object.values(views).forEach((list) => list.cancel()));
	// Back on Matches, the page is back where the player left it once the list has loaded.
	keepScroll('matches', () => view.status !== 'loading');

	// Loads again when the player, the page, the list or the chips change.
	const statesKey = $derived(states.join(','));
	$effect(() => {
		const code = myCode.code;
		const offset = (page - 1) * PAGE_SIZE;
		const list = view;
		void statesKey;
		if (myCode.status === 'ready' && code) untrack(() => void list.load(code, offset));
	});

	// The rows say when a match is on hold, which only the holds list knows. One large page covers
	// almost every player. The rows just leave the hold tag out when it fails.
	$effect(() => {
		if (myCode.status === 'ready' && myCode.code) {
			untrack(() => void listMyHolds(0, { limit: 100 }).catch(() => {}));
		}
	});

	/** The address of a page, keeping the list and its chips unless told otherwise. */
	function href(
		target: number,
		filter: MatchFilter = show,
		chosen: readonly StateFilter[] = states
	): string {
		return `${resolve(ROUTES.matches)}${matchesQuery(filter, target, chosen)}`;
	}

	function go(address: string) {
		// The path is resolve(ROUTES.matches). Only the query is added, which resolve() doesn't take.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- see the line above
		void goto(address, { reset: false });
	}

	// The checked Show option. It follows the address, and moves at once when one is chosen, before
	// the navigation lands.
	let chosen = $derived<string>(show);

	// Each choice changes the address, so a reload or a shared link keeps it. It starts again at
	// the first page. The page stays, so focus stays on what was chosen.
	function choose(value: string) {
		chosen = value;
		go(href(1, value as MatchFilter, []));
	}

	// The chips that are on. They follow the address, and change at once when one is pressed.
	let chips = $derived<string[]>([...states]);
	let chipGroup = $state<HTMLElement | null>(null);

	function chooseStates(next: string[]) {
		chips = next;
		go(href(1, 'all', next as StateFilter[]));
	}

	// Clear goes away once no chip is on, so focus moves to the first chip rather than the page.
	async function clearStates() {
		chooseStates([]);
		await tick();
		chipGroup?.querySelector<HTMLElement>('[data-slot="toggle-group-item"]')?.focus();
	}

	// The Needs you option carries its count, the same list and number as the nav badge, which the
	// layout loads. Like the badge, it shows from 1, and not while the list has failed.
	const needsCount = $derived(needsYou.status === 'error' ? 0 : needsYou.count);
	const pills = $derived(
		MATCH_FILTERS.map((option) =>
			option.value === 'needs-you' && needsCount > 0 ? { ...option, count: needsCount } : option
		)
	);

	// What the list holds, in words: "Needs you", "Disputed or On hold", or nothing for every match.
	const narrowedTo = $derived(show === 'needs-you' ? filterLabel(show) : statesLabel(states));

	// The title changes with the page, so a screen reader hears that a new page loaded. The total is
	// known once a page with matches has loaded. A page past the end has no matches, so it never
	// reads "page 99 of 2".
	const totalPages = $derived(
		view.status === 'ready' && view.items.length > 0 ? Math.ceil(view.count / PAGE_SIZE) : null
	);
	const pastTheEnd = $derived(view.status === 'ready' && view.count > 0 && view.items.length === 0);
	const titleStart = $derived(narrowedTo ? `Matches, ${narrowedTo}` : 'Matches');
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
			<Segmented name="show" label="Show" options={pills} bind:value={() => chosen, choose} />
		</div>

		{#if show === 'all'}
			<!-- The status chips narrow All matches. Needs you is the app's own list, so it has none. -->
			<div class="mt-4 grid gap-2">
				<!-- min-h-8 is Clear's height, so the chips don't move when it comes and goes. -->
				<div class="flex min-h-8 items-center justify-between gap-3">
					<span id="match-states-label" class="text-base font-semibold text-secondary">Status</span>
					{#if chips.length > 0}
						<Button variant="link" size="sm" onclick={clearStates}>
							Clear <span class="sr-only">status filters</span>
						</Button>
					{/if}
				</div>
				<ToggleGroup
					type="multiple"
					bind:ref={chipGroup}
					bind:value={() => chips, chooseStates}
					aria-labelledby="match-states-label"
				>
					{#each STATE_FILTERS as option (option.value)}
						<ToggleGroupItem value={option.value}>
							<CheckIcon class="hidden group-data-[state=on]/toggle:block" aria-hidden="true" />
							{option.label}
						</ToggleGroupItem>
					{/each}
				</ToggleGroup>
			</div>
		{/if}

		{#if view.status === 'error'}
			<div class="mt-8">
				<LoadError kind={view.errorKind} onretry={() => view.load(you, (page - 1) * PAGE_SIZE)} />
			</div>
		{:else if view.status === 'loading'}
			<LoadingState label="Loading your matches…" variant="list" class="mt-8" />
		{:else if view.count === 0 && show === 'needs-you'}
			<Empty class="mt-8">
				<EmptyHeader>
					<EmptyTitle>Nothing to confirm or vouch for</EmptyTitle>
				</EmptyHeader>
				<EmptyContent>
					<Button href={href(1, 'all', [])} variant="outline">See all matches</Button>
				</EmptyContent>
			</Empty>
		{:else if view.count === 0 && states.length > 0}
			<Empty class="mt-8">
				<EmptyHeader>
					<EmptyTitle>No matches are {narrowedTo.toLowerCase()}</EmptyTitle>
				</EmptyHeader>
				<EmptyContent>
					<Button href={href(1, 'all', [])} variant="outline">See all matches</Button>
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
					<Button href={href(1)} variant="outline">Back to the newest</Button>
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
					label={narrowedTo ? `Your matches, ${narrowedTo}` : 'Your matches'}
				/>
				<nav class="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Pages">
					<span class="text-base text-muted" data-testid="range">
						{rangeLabel(view.offset, view.items.length, view.count)}
					</span>
					<div class="flex gap-2">
						<Button variant="outline" size="sm" href={href(newerPage)} disabled={!hasNewer}>
							Newer
						</Button>
						<Button variant="outline" size="sm" href={href(olderPage)} disabled={!hasOlder}>
							Older
						</Button>
					</div>
				</nav>
			</section>
		{/if}
	{/snippet}
</CodeGate>
