<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { isAppError, type AppErrorKind } from '#lib/api/index.js';
	import type { EventMatch, OrganizerEvent } from '#lib/domain/index.js';
	import { LoadError, MatchList, PlayerMatchRow, rangeLabel } from '#lib/features/matches/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyTitle
	} from '#lib/ui/empty/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { addBlocked } from '../change-window.js';
	import { BACK_TO_NEWEST } from '../copy.js';
	import {
		ADD_MATCH,
		LOADING_MATCHES,
		MATCHES_LABEL,
		MATCHES_PAST_THE_END,
		MATCHES_TITLE,
		MATCH_PAGES_LABEL,
		NO_MATCHES_TEXT,
		NO_MATCHES_TITLE
	} from '../event-match-copy.js';
	import { AccountChanged, EVENT_MATCHES_PAGE_SIZE, listEventMatches } from '../services.js';

	/**
	 * The Event page's Matches section: every match of the Event, in any status, newest first, 20
	 * at a time. A row reads the same for a member who played in the match, and opens the match's
	 * page for its organizer. The page is in-page state, as on "Disputes to settle".
	 */
	let { event }: { event: OrganizerEvent } = $props();

	const blocked = $derived(addBlocked(event));

	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let items = $state.raw<EventMatch[]>([]);
	let count = $state(0);
	let offset = $state(0);
	let errorKind = $state<AppErrorKind | null>(null);
	let range = $state<HTMLElement>();
	let reads = 0;

	/** Resolves `false` when the answer was dropped. */
	async function load(from: number): Promise<boolean> {
		const mine = ++reads;
		status = 'loading';
		offset = from;
		try {
			const page = await listEventMatches(event.code, from);
			if (mine !== reads) return false;
			items = page.items;
			count = page.count;
			status = 'ready';
		} catch (error) {
			// For an account that is gone: the page is on its way out, so say nothing.
			if (mine !== reads || error instanceof AccountChanged) return false;
			errorKind = isAppError(error) ? error.kind : null;
			status = 'error';
		}
		return true;
	}

	/** Newer and Older go away while the page loads, so focus moves to what it shows. */
	async function turn(from: number) {
		await load(from);
		await tick();
		range?.focus();
	}

	onMount(() => {
		void load(0);
		return () => reads++;
	});
</script>

<Section title={MATCHES_TITLE} tabindex={-1} class="outline-none">
	<div class="mb-4">
		{#if blocked}
			<p class="max-w-md text-base text-muted">{blocked}</p>
		{:else}
			<Button
				variant="outline"
				href={resolve('/organizer/events/[code]/matches/new', { code: event.code })}
			>
				{ADD_MATCH}
			</Button>
		{/if}
	</div>
	{#if status === 'error'}
		<LoadError kind={errorKind} onretry={() => load(offset)} own={false} />
	{:else if status === 'loading'}
		<LoadingState label={LOADING_MATCHES} variant="list" />
	{:else if count === 0}
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{NO_MATCHES_TITLE}</EmptyTitle>
				<EmptyDescription>{NO_MATCHES_TEXT}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	{:else if items.length === 0}
		<!-- A page past the end: the list got shorter meanwhile. -->
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{MATCHES_PAST_THE_END}</EmptyTitle>
			</EmptyHeader>
			<EmptyContent>
				<Button variant="outline" onclick={() => turn(0)}>{BACK_TO_NEWEST}</Button>
			</EmptyContent>
		</Empty>
	{:else}
		<MatchList matches={items} label={MATCHES_LABEL} underTitle inSection>
			{#snippet row(match)}
				<PlayerMatchRow
					{match}
					player={null}
					organizer
					href={resolve('/organizer/events/[code]/matches/[match]', {
						code: event.code,
						match: match.code
					})}
				/>
			{/snippet}
		</MatchList>
		{#if count > EVENT_MATCHES_PAGE_SIZE}
			<nav
				class="mt-4 flex flex-wrap items-center justify-between gap-3"
				aria-label={MATCH_PAGES_LABEL}
			>
				<span
					bind:this={range}
					tabindex="-1"
					class="text-base text-muted outline-none focus-visible:focus-ring"
				>
					{rangeLabel(offset, items.length, count)}
				</span>
				<div class="flex flex-wrap gap-2">
					<Button
						variant="outline"
						size="sm"
						disabled={offset === 0}
						onclick={() => turn(Math.max(0, offset - EVENT_MATCHES_PAGE_SIZE))}
					>
						Newer
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={offset + items.length >= count}
						onclick={() => turn(offset + EVENT_MATCHES_PAGE_SIZE)}
					>
						Older
					</Button>
				</div>
			</nav>
		{/if}
	{/if}
</Section>
