<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
	import type { SearchFn, SearchResult } from '#lib/features/find-players/index.js';
	import {
		MATCH_THANKS,
		type DraftStore,
		type QueueFn,
		type SubmitFn,
		type SubmitResult
	} from '#lib/features/record-match/index.js';
	import { SimpleButton, SimpleDone } from '#lib/ui/simple/index.js';
	import type { SimpleRecordStep } from './simple-record.js';
	import { leavingRecord } from './leaving.js';
	import SimpleRecordVisit from './simple-record-visit.svelte';

	let {
		own,
		fixing = null,
		onrecorded,
		onqueued,
		onsame,
		...services
	}: {
		/** The signed-in player's own OPEN code. The route mounts this again for another one. */
		own: PlayerCode;
		/** A refused queued match the player chose to fix (`?fix=`), with the backend's errors. */
		fixing?: { id: string; form: unknown; fields: Record<string, string[]> } | null;
		/**
		 * The match was recorded. The page forgets the fixed copy the send was for (`fixId`, none when
		 * it was for none) and hands the match to its page.
		 */
		onrecorded: (result: SubmitResult, fixId?: string) => void;
		/** The match was kept on this device to send later. */
		onqueued: (fixId?: string) => void;
		/** The player said it is the match already there. Nothing was sent. */
		onsame: (code: MatchCode, fixId?: string) => unknown;
		/** Stand-ins for tests. */
		submit?: SubmitFn;
		queue?: QueueFn;
		search?: SearchFn;
		lookup?: (code: PlayerCode) => Promise<SearchResult>;
		drafts?: DraftStore;
		recent?: () => Promise<Match[]>;
	} = $props();

	type Ending = Extract<SimpleRecordStep, { step: 'sent' | 'queued' }>;

	// The ending this page made, kept here because the form under it starts again blank.
	let ended = $state<{ to: Ending; doubles: boolean } | null>(null);
	// Bumped after each send, so the next match starts from a new, blank form.
	let round = $state(0);
	// The refused match whose fix just ended. Only that copy is done: another one to fix (the queue
	// notice's "Fix and record again" on this same page) starts from its own values and errors.
	let endedFix = $state<string | null>(null);
	const visitFixing = $derived(fixing && fixing.id !== endedFix ? fixing : null);
	// While an ending is on its way, the form under it stays as it is, whatever the fixed copy does.
	let held = $state<string | null>(null);
	const formKey = $derived(held ?? `${round}|${visitFixing?.id ?? ''}`);

	const step = $derived(page.state.simpleRecord);
	// The ending shows only while the history is on its entry.
	const ending = $derived(
		ended && JSON.stringify(step) === JSON.stringify(ended.to)
			? { ...ended.to, doubles: ended.doubles }
			: null
	);

	/** End the match with its ending page, in place of the step it was sent from. */
	async function end(to: Ending, doubles: boolean, fixId?: string) {
		// The player is on the way elsewhere: a goto here would undo it.
		if (leavingRecord()) return;
		ended = { to, doubles };
		held = formKey;
		// The ending's address has no `?fix=`: the fixed copy is gone.
		await goto(resolve(ROUTES.record), {
			shallow: true,
			replace: true,
			state: { simpleRecord: to }
		});
		// Behind the ending now, so the blank form shows only once the player goes back.
		if (fixId) endedFix = fixId;
		round++;
		held = null;
		window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
	}
</script>

<!--
	Record a match in Simple view (frontend#761). `SimpleRecordVisit` is one match: the form and its
	steps. This keeps the endings, and starts a new form after each one, so back from an ending never
	shows or sends that match again.
-->
{#if ending?.step === 'sent'}
	<SimpleDone title="Match sent" thanks={MATCH_THANKS}>
		<p>
			{ending.doubles ? 'The other team' : 'The other player'} will be asked to check the score.
		</p>
		{#snippet actions()}
			<SimpleButton
				variant="filled"
				icon={ArrowRightIcon}
				href={resolve('/matches/[code]', { code: ending.code })}
			>
				See the match
			</SimpleButton>
		{/snippet}
	</SimpleDone>
{:else if ending?.step === 'queued'}
	<SimpleDone title="Match saved on this device">
		<p>There is no connection right now. We'll send the match when this device is back online.</p>
		<p>
			{ending.doubles ? 'The other team is' : 'The other player is'} asked to check the score once it
			is sent.
		</p>
	</SimpleDone>
{:else}
	{#key formKey}
		<SimpleRecordVisit
			{own}
			fixing={visitFixing}
			{onrecorded}
			{onqueued}
			{onsame}
			onended={end}
			{...services}
		/>
	{/key}
{/if}
