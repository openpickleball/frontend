<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		GONE_TITLE,
		refusedTitle,
		waitingText,
		type OfflineQueue
	} from '#lib/features/offline/index.js';
	import { MATCH_THANKS } from '#lib/features/record-match/index.js';
	import { SimpleButton, SimpleDone } from '#lib/ui/simple/index.js';

	let {
		id,
		doubles,
		queue
	}: {
		/** The match's id in the queue. */
		id?: string;
		doubles: boolean;
		queue: OfflineQueue;
	} = $props();

	// The match is followed by its id. `queue.sent` alone says it was sent: a match that is just not
	// in the list may have been deleted, sent by another tab, or belong to an account not shown.
	const sent = $derived(id !== undefined && queue.sent.has(id));
	const code = $derived(sent ? queue.sent.get(id!) : null);
	const item = $derived(sent ? undefined : queue.items.find((one) => one.id === id));
	const problem = $derived(item?.problem);

	/** What a match that still waits says. It claims no missing connection while there is one. */
	const waiting = $derived.by(() => {
		const { reason, online, sending } = queue;
		if (!online && !sending && (reason === 'idle' || reason === 'offline' || reason === 'retry')) {
			return "There is no connection right now. We'll send the match when this device is back online.";
		}
		// The device is online, so a last try that found no connection is one to try again.
		return waitingText(1, reason === 'offline' && online ? 'retry' : reason, online, sending);
	});

	const title = $derived.by(() => {
		if (sent) return 'Match sent';
		if (!item) return 'Check your matches';
		if (!problem) return 'Match saved on this device';
		if (problem.kind !== 'again') return refusedTitle(problem);
		return problem.gone ? GONE_TITLE : "This match isn't sent yet";
	});
</script>

<!--
	The ending of a match kept on the device (frontend#936). It follows that one match in the queue.
	Nothing here is a live region: the toast says that it was sent, and the queue's notice above the
	page says what else changed.
-->
<SimpleDone {title} thanks={sent ? MATCH_THANKS : null} attention={!sent && (!item || !!problem)}>
	{#if sent}
		<p>{doubles ? 'The other team' : 'The other player'} will be asked to check the score.</p>
	{:else if !item}
		<p>This match is no longer waiting here. Your matches show what OPEN has.</p>
	{:else if !problem}
		<p>{waiting}</p>
		<p>
			{doubles ? 'The other team is' : 'The other player is'} asked to check the score once it is sent.
		</p>
	{:else if problem.kind !== 'again'}
		<p>It is still saved on this device. See what to do at the top of the page.</p>
	{:else if problem.gone}
		<p>Choose what to do at the top of the page.</p>
	{:else}
		<p>Did you play these teams again? Answer at the top of the page.</p>
	{/if}
	{#snippet actions()}
		{#if code}
			<SimpleButton
				variant="filled"
				icon={ArrowRightIcon}
				href={resolve('/matches/[code]', { code })}
			>
				See the match
			</SimpleButton>
		{:else if !sent && !item}
			<SimpleButton icon={ArrowRightIcon} href={resolve(ROUTES.matches)}>
				See your matches
			</SimpleButton>
		{/if}
	{/snippet}
</SimpleDone>
