<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ProfileHeader, myCode } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '#lib/ui/popover/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { ToggleGroup, ToggleGroupItem } from '#lib/ui/toggle-group/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { keepScroll } from '../keep-scroll.svelte.js';
	import {
		STATE_FILTERS,
		emptyTitle,
		fetcherFor,
		listsEveryMatch,
		matchesQuery,
		statesLabel,
		type StateFilter
	} from '../filter.js';
	import { rangeLabel } from '../format.js';
	import { MatchListView } from '../list-view.svelte.js';
	import { needsYou } from '../needs-you.svelte.js';
	import { PAGE_SIZE, listMyVoidDisputes } from '../services.js';
	import { MY_DISPUTED_VOIDS_TEXT, MY_DISPUTED_VOIDS_TITLE } from '../status.js';
	import CodeGate from './code-gate.svelte';
	import DisputedVoids from './disputed-voids.svelte';
	import EmptyMatches from './empty-matches.svelte';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';

	/**
	 * `page` is 1 for the newest matches, 2 for the next 20, and so on. `states` are the pills that
	 * are on, from `?show=` in the address. Paging stays within them. The paging range ("1–20 of 26")
	 * gives the count, so the page has no count line of its own.
	 */
	let { page = 1, states = [] }: { page?: number; states?: StateFilter[] } = $props();

	// One list that reads the pills at each fetch, so a newer choice of pills wins over an older
	// answer.
	const view = new MatchListView(
		matchCache,
		fetcherFor(() => states)
	);
	onDestroy(() => view.cancel());
	// Back on Matches, the page is back where the player left it once the list has loaded.
	keepScroll('matches', () => view.status !== 'loading');

	// Loads again when the player, the page or the pills change.
	const statesKey = $derived(states.join(','));
	$effect(() => {
		const code = myCode.code;
		const offset = (page - 1) * PAGE_SIZE;
		void statesKey;
		if (myCode.status === 'ready' && code) untrack(() => void view.load(code, offset));
	});

	/** The address of a page, keeping the pills unless told otherwise. */
	function href(target: number, chosen: readonly StateFilter[] = states): string {
		return `${resolve(ROUTES.matches)}${matchesQuery(chosen, target)}`;
	}

	function go(address: string) {
		// The path is resolve(ROUTES.matches). Only the query is added, which resolve() doesn't take.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- see the line above
		void goto(address, { reset: false });
	}

	// The pills that are on. They follow the address, and change at once when one is pressed. Each
	// choice changes the address, so a reload or a shared link keeps it, and starts again at page 1.
	let chips = $derived<string[]>([...states]);
	let chipGroup = $state<HTMLElement | null>(null);

	function chooseStates(next: string[]) {
		chips = next;
		go(href(1, next as StateFilter[]));
	}

	// Clear goes away once nothing is picked, so focus moves to the first pill rather than the page.
	async function clearFilters() {
		chips = [];
		go(href(1, []));
		await tick();
		chipGroup?.querySelector<HTMLElement>('[data-slot="toggle-group-item"]')?.focus();
	}

	// The Needs you pill carries its count, the same list and number as the nav badge, which the
	// layout loads. It shows 0 too, so the pill keeps its width. Until the list has loaded, or if it
	// failed, the count's room stays empty.
	const needsCount = $derived(needsYou.status === 'ready' ? needsYou.count : undefined);

	// What the list holds, in words: "Needs you", "Disputed or On hold", or nothing for every match.
	const narrowedTo = $derived(listsEveryMatch(states) ? '' : statesLabel(states));

	// The title changes with the page, so a screen reader hears that a new page loaded. The total is
	// known once a page with matches has loaded. A page past the end has no matches, so it never
	// reads "page 99 of 2".
	const totalPages = $derived(
		view.status === 'ready' && view.items.length > 0 ? Math.ceil(view.count / PAGE_SIZE) : null
	);
	const pastTheEnd = $derived(view.status === 'ready' && view.count > 0 && view.items.length === 0);
	// The picks in words, for the section title and the tab title: "Matches · Needs you".
	const picked = $derived(!listsEveryMatch(states));
	const sectionTitle = $derived(!picked ? 'Your matches' : `Matches · ${narrowedTo}`);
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

<Trail items={[{ label: 'Home', href: resolve(ROUTES.home) }, { label: 'Matches' }]} />
<!-- The player's avatar and name as the h1, once the name is known.
	Until then (loading, signed out, or no player yet) the h1 is just "Matches". -->
{#if myCode.status === 'ready' && myCode.displayName}
	<ProfileHeader
		name={myCode.displayName}
		picture={myCode.picture}
		titleId="matches-title"
		compact
	/>
{:else}
	<h1 class="page-title">Matches</h1>
{/if}

<CodeGate>
	{#snippet children(you)}
		<Section title={sectionTitle} data-testid="matches-section">
			{#snippet aside()}
				<Popover>
					<PopoverTrigger>
						{#snippet child({ props })}
							<Button {...props} variant="outline" size="sm">
								<SlidersHorizontalIcon aria-hidden="true" />
								Filter
							</Button>
						{/snippet}
					</PopoverTrigger>
					<!-- w-80 is the most it takes; max-w-[calc(100vw-2rem)] (calc, so allowed) keeps it inside
					     the phone gutter on a 320px screen. -->
					<PopoverContent
						role="dialog"
						aria-label="Filter matches"
						align="end"
						class="w-80 max-w-[calc(100vw-2rem)]"
					>
						<div class="grid gap-4">
							<div class="grid gap-2">
								<span id="match-states-label" class="text-base font-semibold text-secondary">
									Status
								</span>
								<ToggleGroup
									type="multiple"
									bind:ref={chipGroup}
									bind:value={() => chips, chooseStates}
									aria-labelledby="match-states-label"
								>
									{#each STATE_FILTERS as option (option.value)}
										{@const count = option.value === 'needs-you' ? needsCount : undefined}
										<ToggleGroupItem
											value={option.value}
											aria-label={count === undefined ? undefined : `${option.label}, ${count}`}
										>
											<!-- Plus off, check on, in the same slot, so a pill never changes size. -->
											<PlusIcon class="group-data-[state=on]/toggle:hidden" aria-hidden="true" />
											<CheckIcon
												class="hidden group-data-[state=on]/toggle:block"
												aria-hidden="true"
											/>
											{option.label}
											{#if option.value === 'needs-you'}
												<span
													class="min-w-5 text-left font-normal tabular-nums"
													data-testid="pill-count"
												>
													{count ?? ''}
												</span>
											{/if}
										</ToggleGroupItem>
									{/each}
								</ToggleGroup>
							</div>
							{#if chips.length > 0}
								<div>
									<Button variant="link" size="sm" class="px-0" onclick={clearFilters}>
										Clear <span class="sr-only">filters</span>
									</Button>
								</div>
							{/if}
						</div>
					</PopoverContent>
				</Popover>
			{/snippet}
			{#if view.status === 'error'}
				<div>
					<LoadError kind={view.errorKind} onretry={() => view.load(you, (page - 1) * PAGE_SIZE)} />
				</div>
			{:else if view.status === 'loading'}
				<LoadingState label="Loading your matches…" variant="list" />
			{:else if view.count === 0 && !listsEveryMatch(states)}
				<Empty>
					<EmptyHeader>
						<EmptyTitle>{emptyTitle(states)}</EmptyTitle>
					</EmptyHeader>
					<EmptyContent>
						<Button href={href(1, [])} variant="outline">See all matches</Button>
					</EmptyContent>
				</Empty>
			{:else if view.count === 0}
				<EmptyMatches />
			{:else if view.items.length === 0}
				<!-- A page number past the end, such as an old link. -->
				<Empty>
					<EmptyHeader>
						<EmptyTitle>There are no matches on this page</EmptyTitle>
					</EmptyHeader>
					<EmptyContent>
						<Button href={href(1)} variant="outline">Back to the newest</Button>
					</EmptyContent>
				</Empty>
			{:else}
				<div>
					<MatchList inSection matches={view.matches} {you} label={sectionTitle} />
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
				</div>
			{/if}
		</Section>
		{#if picked && states.includes('disputed')}
			<!-- A match whose void is disputed stays voided, so the list above hasn't got it. -->
			<DisputedVoids
				{you}
				title={MY_DISPUTED_VOIDS_TITLE}
				text={MY_DISPUTED_VOIDS_TEXT}
				fetch={listMyVoidDisputes}
			/>
		{/if}
	{/snippet}
</CodeGate>
