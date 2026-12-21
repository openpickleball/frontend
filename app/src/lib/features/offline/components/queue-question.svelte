<script lang="ts">
	import { tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { reportOf, sameScores, type Match, type MatchCode } from '#lib/domain/index.js';
	import {
		SameTeamsQuestion,
		findEarlierReports,
		reportOfBody
	} from '#lib/features/same-teams/index.js';
	import { GONE_TITLE, goneText, matchSummary } from '../copy.js';
	import type { QueuedMatch } from '../types.js';

	/** Asks about one queued match whose teams already have a match that day (frontend#783). */
	let {
		item,
		online,
		busy,
		failed,
		onyes,
		onno,
		onread,
		onrecord,
		ondelete,
		readEarlier = findEarlierReports
	}: {
		item: QueuedMatch;
		online: boolean;
		/** An answer is being stored. */
		busy: boolean;
		/** Why the last answer could not be stored. */
		failed?: string;
		/** Both answers carry the matches the question showed, so a newer question is never answered. */
		onyes: (shown: MatchCode[]) => void;
		/** No reads the earlier matches again first, with `read`: one that no longer stands is no answer. */
		/**
		 * Resolves to true when No's read changed the question in place: focus goes to it then, so the
		 * player hears what it asks about now before answering again.
		 */
		onno: (shown: MatchCode[], read: () => Promise<MatchCode[]>) => Promise<boolean>;
		/** "Record this match" and "Delete", once none of the earlier matches stands (`gone`). */
		onrecord: (shown: MatchCode[]) => void;
		ondelete: (shown: MatchCode[]) => void;
		/** The earlier matches were read: `there` is what OPEN has now that the match doesn't name. */
		onread: (shown: MatchCode[], there: MatchCode[]) => void;
		/** Reads the earlier matches, for their scores. Tests pass their own. */
		readEarlier?: typeof findEarlierReports;
	} = $props();

	const codes = $derived(item.problem?.earlier ?? []);
	const gone = $derived(item.problem?.gone === true);
	const id = $props.id();
	const lineup = () => ({ ...reportOfBody(item.body), format: item.body.format });
	/**
	 * The reports a read found that the match doesn't name yet, in the order a send asks about them
	 * (`orderEarlier`): those with the same scores first. The read gives them newest first, and the
	 * sort keeps that order otherwise. Those the match names are earlier answers of the player's.
	 */
	const unnamed = (matches: Match[]) => {
		const named: readonly string[] = item.body.separate_from ?? [];
		const own = reportOfBody(item.body);
		const rank = (match: Match) => (sameScores(reportOf(match), own) ? 0 : 1);
		return matches
			.filter((match) => !named.includes(match.code))
			.sort((a, b) => rank(a) - rank(b))
			.map((match) => match.code);
	};
	/** The question's box, which takes focus when No changes what it asks about. */
	let box = $state<HTMLDivElement | null>(null);

	async function answerNo() {
		if (!(await onno(codes, readNow))) return;
		await tick();
		box?.focus();
	}

	/** A fresh read of what OPEN has now, for No. */
	const readNow = async () => unnamed(await readEarlier(lineup()));
	let found = $state.raw<Match[]>([]);
	/** The matches with their scores once they are read, and links alone until then. */
	const earlier = $derived(codes.map((code) => found.find((match) => match.code === code) ?? code));

	// Only the codes are on the device. The queue makes new objects on every read of its store, so
	// this follows what they say and not which object says it.
	const asked = $derived(JSON.stringify([item.body, codes]));
	$effect(() => {
		void asked;
		// A question that is moot reads nothing more: the player decides.
		if (!online || gone) return;
		let current = true;
		const { body } = untrack(() => item);
		const shown = untrack(() => codes);
		readEarlier({ ...reportOfBody(body), format: body.format }).then(
			(matches) => {
				if (!current) return;
				found = matches;
				onread(shown, unnamed(matches));
			},
			() => {
				// The links alone are enough to answer.
			}
		);
		return () => {
			current = false;
		};
	});
</script>

{#if gone}
	<Alert variant="destructive" data-testid="queue-gone">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle id="{id}-title">{GONE_TITLE}</AlertTitle>
		<AlertDescription class="grid gap-2">
			<p id="{id}-about" class="text-secondary">{matchSummary(item)}</p>
			<p id="{id}-why">{goneText(codes.length)}</p>
			{@render failure()}
			<div class="flex flex-wrap gap-3">
				<Button
					size="sm"
					class="min-h-11"
					aria-disabled={busy || undefined}
					aria-describedby="{id}-title {id}-about {id}-why"
					onclick={() => !busy && onrecord(codes)}
				>
					{#if busy}<Spinner /> Sending…{:else}Record this match{/if}
				</Button>
				<Button
					variant="outline"
					size="sm"
					class="min-h-11"
					aria-disabled={busy || undefined}
					aria-describedby="{id}-title {id}-about {id}-why"
					onclick={() => !busy && ondelete(codes)}
				>
					Delete
				</Button>
			</div>
		</AlertDescription>
	</Alert>
{:else}
	<SameTeamsQuestion
		{earlier}
		own={item.own}
		{busy}
		onyes={() => onyes(codes)}
		bind:ref={box}
		onno={() => void answerNo()}
	>
		<p class="text-secondary">{matchSummary(item)}</p>
		{@render failure()}
	</SameTeamsQuestion>
{/if}

{#snippet failure()}
	{#if failed}
		<!-- Focused by script after a failed answer. It is not a control, so no focus ring. -->
		<p
			id={`queued-failed-${item.id}`}
			tabindex="-1"
			class="border-l-4 border-danger pl-3 font-semibold text-danger outline-none"
		>
			{failed}
		</p>
	{/if}
{/snippet}
