<script lang="ts">
	import { untrack } from 'svelte';
	import type { Match, MatchCode } from '#lib/domain/index.js';
	import {
		SameTeamsQuestion,
		findEarlierReports,
		reportOfBody
	} from '#lib/features/same-teams/index.js';
	import { matchSummary } from '../copy.js';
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
		onno: (shown: MatchCode[]) => void;
		/** The earlier matches were read: of those `shown`, `there` are the ones that still stand. */
		onread: (shown: MatchCode[], there: MatchCode[]) => void;
		/** Reads the earlier matches, for their scores. Tests pass their own. */
		readEarlier?: typeof findEarlierReports;
	} = $props();

	const codes = $derived(item.problem?.earlier ?? []);
	let found = $state.raw<Match[]>([]);
	/** The matches with their scores once they are read, and links alone until then. */
	const earlier = $derived(codes.map((code) => found.find((match) => match.code === code) ?? code));

	// Only the codes are on the device. The queue makes new objects on every read of its store, so
	// this follows what they say and not which object says it.
	const asked = $derived(JSON.stringify([item.body, codes]));
	$effect(() => {
		void asked;
		if (!online) return;
		let current = true;
		const { body } = untrack(() => item);
		const shown = untrack(() => codes);
		readEarlier({ ...reportOfBody(body), format: body.format }).then(
			(matches) => {
				if (!current) return;
				found = matches;
				onread(
					shown,
					matches.map((match) => match.code)
				);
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

<SameTeamsQuestion
	{earlier}
	own={item.own}
	{busy}
	onyes={() => onyes(codes)}
	onno={() => onno(codes)}
>
	<p class="text-secondary">{matchSummary(item)}</p>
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
</SameTeamsQuestion>
