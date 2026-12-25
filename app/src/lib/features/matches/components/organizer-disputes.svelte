<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, type Match, type PlayerCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Disclosure, WHAT_THIS_MEANS } from '#lib/ui/disclosure/index.js';
	import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '#lib/ui/empty/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { matchCache } from '../cache.svelte.js';
	import { MatchListView } from '../list-view.svelte.js';
	import {
		listOrganizerDisputes,
		listOrganizerHolds,
		listOrganizerVoidDisputes,
		mayListOrganizerDisputes
	} from '../services.js';
	import {
		DISPUTES_EMPTY_TEXT,
		DISPUTES_EMPTY_TITLE,
		DISPUTES_LABEL,
		DISPUTES_LIST,
		DISPUTES_NEED_PROFILE,
		DISPUTES_NEED_TWO_FACTOR,
		DISPUTES_TITLE,
		DISPUTES_TRIAL_ABOUT,
		DISPUTES_TRIAL_MORE,
		DISPUTES_TRIAL_NOTE,
		FINISH_PROFILE,
		HOLDS_LOADING,
		HOLDS_PAGES,
		HOLDS_PAST_THE_END,
		HOLDS_TEXT,
		HOLDS_TITLE,
		VOID_DISPUTES_LIST,
		VOID_DISPUTES_LOADING,
		VOID_DISPUTES_PAGES,
		VOID_DISPUTES_TEXT,
		VOID_DISPUTES_TITLE
	} from '../settle.js';
	import CodeGate from './code-gate.svelte';
	import MatchListSection from './match-list-section.svelte';
	import MatchRow from './match-row.svelte';
	import PagedMatchList from './paged-match-list.svelte';

	/**
	 * The organizer area's "Disputes to settle": the disputed matches of the account's
	 * organizers' Events that it may settle, 20 at a time, newest first. Each row opens the match,
	 * where the settle controls are. The page is in-page state, since `?page=` is the Events
	 * list's. Without two-factor the backend lists none, so the section asks for no list and says
	 * why. The page's top already has the "Set up two-factor" link then (`OrganizerEvents`).
	 * Under it, "Disputed voids to settle" and then "Held matches", the ones the member may vouch
	 * for, each only when there are any or they did not load.
	 * Display only: the backend decides what the list holds.
	 */

	const view = new MatchListView(matchCache, (_, offset) => listOrganizerDisputes(offset));
	onDestroy(() => view.cancel());

	// Ask once the account may list them, and again if that changes (two-factor turned on).
	const allowed = $derived(mayListOrganizerDisputes());
	const you = $derived(myCode.status === 'ready' ? myCode.code : null);
	/**
	 * The gate would show the details form here, among the Events and the lists. Profile details has
	 * the same form. The gate stays for every other state, so it still starts the read of the code.
	 */
	const noProfile = $derived(
		myCode.status === 'needs-details' || myCode.status === 'confirm-details'
	);
	$effect(() => {
		const player = you;
		if (allowed && player) untrack(() => void view.load(player));
	});
</script>

{#if session.isOrganizer}
	<Section title={DISPUTES_TITLE} tabindex={-1} class="outline-none">
		{#if session.organizers?.some((m) => m.in_trial)}
			<div class="mb-4 max-w-md text-base text-muted">
				<p>{DISPUTES_TRIAL_NOTE}</p>
				<Disclosure title={WHAT_THIS_MEANS} about={DISPUTES_TRIAL_ABOUT}>
					<p>{DISPUTES_TRIAL_MORE}</p>
				</Disclosure>
			</div>
		{/if}
		{#if session.mfaEnrolled === false}
			<p class="max-w-md text-muted">{DISPUTES_NEED_TWO_FACTOR}</p>
		{:else if noProfile}
			<div class="grid max-w-md justify-items-start gap-2 text-base text-muted">
				<p>{DISPUTES_NEED_PROFILE}</p>
				<Button variant="link" size="inline" href={resolve(ROUTES.profileDetails)}>
					{FINISH_PROFILE}
				</Button>
			</div>
		{:else}
			<CodeGate>
				{#snippet children(you: PlayerCode)}
					<PagedMatchList
						{view}
						{you}
						label={DISPUTES_LABEL}
						loading="Loading disputes…"
						pages="Dispute pages"
						list={DISPUTES_LIST}
					>
						{#snippet empty()}
							<Empty>
								<EmptyHeader>
									<EmptyTitle>{DISPUTES_EMPTY_TITLE}</EmptyTitle>
									<EmptyDescription>{DISPUTES_EMPTY_TEXT}</EmptyDescription>
								</EmptyHeader>
							</Empty>
						{/snippet}
					</PagedMatchList>
				{/snippet}
			</CodeGate>
		{/if}
	</Section>
	<!-- Each has its own list and its own load, so one that fails doesn't hide another. -->
	{#if allowed && you}
		<MatchListSection
			{you}
			title={VOID_DISPUTES_TITLE}
			text={VOID_DISPUTES_TEXT}
			loading={VOID_DISPUTES_LOADING}
			pages={VOID_DISPUTES_PAGES}
			fetch={listOrganizerVoidDisputes}
			list={VOID_DISPUTES_LIST}
		/>
		<MatchListSection
			{you}
			title={HOLDS_TITLE}
			text={HOLDS_TEXT}
			loading={HOLDS_LOADING}
			pages={HOLDS_PAGES}
			pastTheEnd={HOLDS_PAST_THE_END}
			fetch={listOrganizerHolds}
			list={HOLDS_TITLE}
		>
			<!-- The match itself doesn't say that it is held, so the row gets its hold for the tag. -->
			{#snippet row(match: Match)}
				<MatchRow {match} {you} hold={matchCache.holdOf(match.code)} />
			{/snippet}
		</MatchListSection>
	{/if}
{/if}
