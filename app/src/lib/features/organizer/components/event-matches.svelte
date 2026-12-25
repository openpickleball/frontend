<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { EventMatch, OrganizerEvent } from '#lib/domain/index.js';
	import { LoadError, MatchList, PlayerMatchRow } from '#lib/features/matches/index.js';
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
	import { BACK_TO_NEWEST, UPLOAD_ANCHOR, UPLOAD_RESULTS } from '../copy.js';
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
	import { PagedList } from '../paged-list.svelte.js';
	import { EVENT_MATCHES_PAGE_SIZE, listEventMatches } from '../services.js';
	import PageNav from './page-nav.svelte';

	/**
	 * The Event page's Matches section: every match of the Event, in any status, newest first, 20
	 * at a time. A row reads the same for a member who played in the match, and opens the match's
	 * page for its organizer. It is the first section, so it has the way to the upload form below it.
	 * The page is in-page state, as on "Disputes to settle".
	 */
	let { event }: { event: OrganizerEvent } = $props();

	const blocked = $derived(addBlocked(event));

	const list = new PagedList<EventMatch>(
		(offset) => listEventMatches(event.code, offset),
		EVENT_MATCHES_PAGE_SIZE
	);

	onMount(() => {
		void list.load(0);
		return () => list.stop();
	});
</script>

<Section title={MATCHES_TITLE} tabindex={-1} class="outline-none">
	<div class="@container mb-4 grid gap-4">
		<div class="flex flex-wrap gap-3">
			<Button href="#{UPLOAD_ANCHOR}">{UPLOAD_RESULTS}</Button>
			{#if !blocked}
				<Button
					variant="outline"
					href={resolve('/organizer/events/[code]/matches/new', { code: event.code })}
				>
					{ADD_MATCH}
				</Button>
			{/if}
		</div>
		{#if blocked}<p class="max-w-md text-base text-muted">{blocked}</p>{/if}
	</div>
	{#if list.status === 'error'}
		<LoadError kind={list.errorKind} onretry={list.retry} own={false} />
	{:else if list.status === 'loading'}
		<LoadingState label={LOADING_MATCHES} variant="list" />
	{:else if list.count === 0}
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{NO_MATCHES_TITLE}</EmptyTitle>
				<EmptyDescription>{NO_MATCHES_TEXT}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	{:else if list.items.length === 0}
		<!-- A page past the end: the list got shorter meanwhile. -->
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{MATCHES_PAST_THE_END}</EmptyTitle>
			</EmptyHeader>
			<EmptyContent>
				<Button variant="outline" onclick={() => list.turn(0)}>
					{BACK_TO_NEWEST}
				</Button>
			</EmptyContent>
		</Empty>
	{:else}
		<MatchList matches={list.items} label={MATCHES_LABEL} underTitle inSection>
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
		<PageNav {list} label={MATCH_PAGES_LABEL} />
	{/if}
</Section>
