<script lang="ts">
	import { untrack } from 'svelte';
	import type { AppErrorKind } from '#lib/api/index.js';
	import type { Match, PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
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
	import { rangeLabel } from '../format.js';
	import { PAGE_SIZE, listOrganizerDisputes, mayListOrganizerDisputes } from '../services.js';
	import {
		BACK_TO_NEWEST,
		DISPUTES_EMPTY_TEXT,
		DISPUTES_EMPTY_TITLE,
		DISPUTES_LABEL,
		DISPUTES_NEED_TWO_FACTOR,
		DISPUTES_PAST_THE_END,
		DISPUTES_TITLE,
		DISPUTES_TRIAL_NOTE
	} from '../settle.js';
	import CodeGate from './code-gate.svelte';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';

	/**
	 * The organizer area's "Disputes to settle": the disputed matches of the account's
	 * organizers' Events that it may settle, 20 at a time, newest first. Each row opens the match,
	 * where the settle controls are. The page is in-page state, since `?page=` is the Events
	 * list's. Without two-factor the backend lists none, so the section asks for no list and says
	 * why. The page's top already has the "Set up two-factor" link then (`OrganizerEvents`).
	 * Display only: the backend decides what the list holds.
	 */

	let status = $state<'loading' | 'ready' | 'error'>('loading');
	let items = $state<Match[]>([]);
	let count = $state(0);
	let offset = $state(0);
	let errorKind = $state<AppErrorKind | null>(null);
	let reads = 0;

	async function load(from: number) {
		const mine = ++reads;
		status = 'loading';
		try {
			const page = await listOrganizerDisputes(from);
			if (mine !== reads) return;
			items = page.items;
			count = page.count;
			offset = from;
			status = 'ready';
		} catch (error) {
			if (mine !== reads) return;
			errorKind =
				typeof error === 'object' && error !== null && 'kind' in error
					? (error.kind as AppErrorKind)
					: null;
			status = 'error';
		}
	}

	// Ask once the account may list them, and again if that changes (two-factor turned on).
	const allowed = $derived(mayListOrganizerDisputes());
	$effect(() => {
		if (allowed) untrack(() => void load(0));
	});

	const hasNewer = $derived(offset > 0);
	const hasOlder = $derived(offset + items.length < count);
</script>

{#if session.isOrganizer}
	<Section title={DISPUTES_TITLE}>
		{#if session.organizers?.some((m) => m.in_trial)}
			<p class="mb-4 max-w-md text-base text-muted">{DISPUTES_TRIAL_NOTE}</p>
		{/if}
		{#if session.mfaEnrolled === false}
			<p class="max-w-md text-muted">{DISPUTES_NEED_TWO_FACTOR}</p>
		{:else}
			<CodeGate>
				{#snippet children(you: PlayerCode)}
					{#if status === 'error'}
						<LoadError kind={errorKind} onretry={() => load(offset)} />
					{:else if status === 'loading'}
						<LoadingState label="Loading disputes…" variant="line" />
					{:else if count === 0}
						<Empty>
							<EmptyHeader>
								<EmptyTitle>{DISPUTES_EMPTY_TITLE}</EmptyTitle>
								<EmptyDescription>{DISPUTES_EMPTY_TEXT}</EmptyDescription>
							</EmptyHeader>
						</Empty>
					{:else if items.length === 0}
						<!-- A page past the end: a dispute on an earlier page was settled meanwhile. -->
						<Empty>
							<EmptyHeader>
								<EmptyTitle>{DISPUTES_PAST_THE_END}</EmptyTitle>
							</EmptyHeader>
							<EmptyContent>
								<Button variant="outline" onclick={() => load(0)}>{BACK_TO_NEWEST}</Button>
							</EmptyContent>
						</Empty>
					{:else}
						<MatchList matches={items} {you} label={DISPUTES_LABEL} underTitle />
						{#if count > PAGE_SIZE}
							<nav
								class="mt-4 flex flex-wrap items-center justify-between gap-3"
								aria-label="Dispute pages"
							>
								<span class="text-base text-muted">{rangeLabel(offset, items.length, count)}</span>
								<div class="flex gap-2">
									<Button
										variant="outline"
										size="sm"
										disabled={!hasNewer}
										onclick={() => load(Math.max(0, offset - PAGE_SIZE))}
									>
										Newer
									</Button>
									<Button
										variant="outline"
										size="sm"
										disabled={!hasOlder}
										onclick={() => load(offset + PAGE_SIZE)}
									>
										Older
									</Button>
								</div>
							</nav>
						{/if}
					{/if}
				{/snippet}
			</CodeGate>
		{/if}
	</Section>
{/if}
