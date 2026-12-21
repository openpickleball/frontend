<script lang="ts">
	import { tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CloudUploadIcon from '@lucide/svelte/icons/cloud-upload';
	import { resolve } from '$app/paths';
	import { askNow, type MatchCode } from '#lib/domain/index.js';
	import type { findEarlierReports } from '#lib/features/same-teams/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import QueueQuestion from './queue-question.svelte';
	import {
		answerNotSavedText,
		deleteFailedText,
		expiredText,
		matchSummary,
		problemLines,
		waitingText,
		waitingTitle
	} from '../copy.js';
	import { MAX_QUEUE_AGE_DAYS, offlineQueue, type OfflineQueue } from '../queue.svelte.js';
	import type { QueuedMatch } from '../types.js';

	let {
		queue = offlineQueue,
		onfix,
		onopen,
		readEarlier
	}: {
		/** The queue to show. Tests pass their own. */
		queue?: OfflineQueue;
		/** Open the record form with this refused match, so the player can fix it. */
		onfix: (item: QueuedMatch) => void;
		/**
		 * Open the match already there, once the player said a waiting one is the same match and it is
		 * deleted from the device.
		 */
		onopen?: (code: MatchCode) => void;
		/** How a question reads the earlier matches. Tests pass their own. */
		readEarlier?: typeof findEarlierReports;
	} = $props();

	const expired = $derived(expiredText(queue.expired, MAX_QUEUE_AGE_DAYS));
	const waiting = $derived(queue.waiting.length);
	// "Send now" when sending again could help: online, not waiting on sign-in. While a send is under
	// way the button stays in place with aria-disabled, so focus stays on it. After two-factor is set
	// up or confirmed, or the updated terms accepted, sending again works, so it is offered then too.
	const canSend = $derived(
		queue.online &&
			(queue.sending ||
				queue.reason === 'retry' ||
				queue.reason === 'idle' ||
				queue.reason === 'mfa' ||
				queue.reason === 'agreements')
	);

	let heading = $state<HTMLElement | null>(null);
	/** What to say on a match whose delete or answer could not be stored, by id. */
	let failed = $state<Record<string, string>>({});
	/** The matches whose answer is being stored, by id. */
	let answering = $state<Record<string, boolean>>({});

	function sendNow() {
		if (!queue.sending) void queue.flush();
	}

	/** Delete a refused match. */
	async function remove(id: string) {
		if (await stored(id, () => queue.remove(id), deleteFailedText)) await moveFocus();
	}

	/** "Yes, we played again": the queue names the matches shown and sends it. */
	async function playedAgain(id: string, shown: MatchCode[]) {
		answering[id] = true;
		const done = await stored(id, () => queue.playedAgain(id, shown), answerNotSavedText);
		delete answering[id];
		if (done) await moveFocus();
	}

	/**
	 * "No, it's the same match": read the earlier matches again, then delete the waiting one and open
	 * the one already there. When OPEN has other matches now than the question showed (one voided, or
	 * corrected into a new one), nothing is deleted: the question follows what OPEN has now, which the
	 * player hasn't seen. When the read fails, the player's answer stands.
	 */
	async function sameMatch(
		id: string,
		shown: MatchCode[],
		read: () => Promise<MatchCode[]>
	): Promise<boolean> {
		let deleted = false;
		answering[id] = true;
		const there = await read().catch(() => null);
		const named = (queue.items.find((item) => item.id === id)?.body.separate_from ??
			[]) as MatchCode[];
		// `askNow` gives `shown` itself when the read changes nothing it asks about.
		const asks = there && askNow(shown, there, named);
		if (asks && !(asks.length === shown.length && asks.every((code, i) => code === shown[i]))) {
			// When the device can't store what OPEN has now, the No is not taken: say so.
			const kept = await stored(
				id,
				() => queue.stillThere(id, shown, there, true),
				answerNotSavedText
			);
			delete answering[id];
			if (!kept) return false;
			await tick();
			if (!notice?.contains(document.activeElement)) await moveFocus();
			// Still a question, about what OPEN has now: the player has to see it before answering.
			return queue.asking.some((item) => item.id === id && item.problem?.gone !== true);
		}
		const done = await stored(
			id,
			async () => {
				deleted = await queue.sameMatch(id, shown);
			},
			deleteFailedText
		);
		delete answering[id];
		if (!done) return false;
		await moveFocus();
		// Nothing was deleted when another tab changed the match: the notice shows where it stands now.
		if (deleted) onopen?.(shown[0]);
		return false;
	}

	/** True while focus is in the notice, so a part that leaves by itself can pass focus on. */
	let focusInside = false;

	/** "Record this match", once the earlier matches no longer stand: send it as it is. */
	async function recordGone(id: string, shown: MatchCode[]) {
		answering[id] = true;
		const done = await stored(id, () => queue.recordGone(id, shown), answerNotSavedText);
		delete answering[id];
		if (done) await moveFocus();
	}

	/** "Delete", once the earlier matches no longer stand. */
	async function deleteGone(id: string, shown: MatchCode[]) {
		answering[id] = true;
		const done = await stored(id, () => queue.deleteGone(id, shown), deleteFailedText);
		delete answering[id];
		if (done) await moveFocus();
	}

	/**
	 * Follow what OPEN still has. When the device can't store that, the question stays as it was.
	 * A match that left the question can take focus with it: focus moves on then, as after a delete.
	 */
	async function stillThere(id: string, shown: MatchCode[], there: MatchCode[], checked = false) {
		await queue.stillThere(id, shown, there, checked).catch(() => {});
		await tick();
		if (focusInside && !notice?.contains(document.activeElement)) await moveFocus();
	}

	/** Change the device's copy. When that fails, say `message` on the match, with focus on it. */
	async function stored(id: string, change: () => Promise<unknown>, message: string) {
		try {
			await change();
		} catch {
			failed[id] = message;
			await tick();
			document.getElementById(`queued-failed-${id}`)?.focus();
			return false;
		}
		delete failed[id];
		return true;
	}

	// The last match can leave by itself, once it is sent. Focus inside the notice moves on first.
	let notice = $state<HTMLElement | null>(null);
	$effect.pre(() => {
		if (queue.unsent > 0) return;
		if (untrack(() => notice)?.contains(document.activeElement)) void moveFocus();
	});

	/** The control that had focus is gone. Focus never falls to the page. */
	async function moveFocus() {
		await tick();
		if (heading) {
			heading.focus();
			return;
		}
		// Nothing is left to show, so the notice is gone. Land on the page's main area, the way the
		// shell's skip link does: a tabindex only for this focus, gone again on blur.
		const main = document.getElementById('main');
		if (main) {
			const had = main.hasAttribute('tabindex');
			if (!had) {
				main.tabIndex = -1;
				main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
			}
			main.focus({ preventScroll: true });
		}
	}
</script>

<svelte:document onfocusin={(event) => (focusInside = !!notice?.contains(event.target as Node))} />

{#if expired}
	<section aria-label="Matches deleted" class="grid gap-4 pt-4">
		<Alert data-testid="queue-expired">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>Matches deleted</AlertTitle>
			<AlertDescription class="grid gap-2">
				<p>{expired}</p>
				<div>
					<Button
						variant="outline"
						size="sm"
						class="min-h-11"
						onclick={() => void queue.dismissExpired()}
					>
						OK
					</Button>
				</div>
			</AlertDescription>
		</Alert>
	</section>
{/if}

{#if queue.unsent > 0}
	<section aria-labelledby="queue-heading" class="grid gap-4 pt-4 pb-4" bind:this={notice}>
		<h2 id="queue-heading" class="sr-only outline-none" tabindex="-1" bind:this={heading}>
			Matches not sent yet
		</h2>
		{#if waiting > 0}
			<Alert data-testid="queue-waiting">
				<CloudUploadIcon aria-hidden="true" />
				<AlertTitle>{waitingTitle(waiting)}</AlertTitle>
				<AlertDescription class="grid gap-2">
					<p>{waitingText(waiting, queue.reason, queue.online, queue.sending)}</p>
					{#if canSend}
						<div>
							<Button
								variant="outline"
								size="sm"
								class="min-h-11"
								aria-disabled={queue.sending ? 'true' : undefined}
								onclick={sendNow}
							>
								{#if queue.sending}<Spinner /> Sending…{:else}Send now{/if}
							</Button>
						</div>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}
		{#each queue.asking as item (item.id)}
			<QueueQuestion
				{item}
				online={queue.online}
				busy={answering[item.id] ?? false}
				failed={failed[item.id]}
				onyes={(shown) => void playedAgain(item.id, shown)}
				onno={(shown, read) => sameMatch(item.id, shown, read)}
				onrecord={(shown) => void recordGone(item.id, shown)}
				ondelete={(shown) => void deleteGone(item.id, shown)}
				onread={(shown, there) => void stillThere(item.id, shown, there)}
				{readEarlier}
			/>
		{/each}
		{#each queue.refused as item (item.id)}
			{@const existing = item.problem?.code}
			{@const summaryId = `queued-${item.id}`}
			<Alert variant="destructive" data-testid="queue-refused">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{item.problem?.kind === 'duplicate'
						? 'This match is already recorded'
						: "This match wasn't recorded"}
				</AlertTitle>
				<AlertDescription class="grid gap-2">
					<p id={summaryId} class="text-secondary">{matchSummary(item)}</p>
					<ul class="grid gap-1">
						{#each problemLines(item) as line (line)}
							<li>{line}</li>
						{/each}
					</ul>
					{#if existing}
						<p>
							<Button
								variant="link"
								size="inline"
								href={resolve('/matches/[code]', { code: existing })}
							>
								See the match
							</Button>
						</p>
					{/if}
					{#if failed[item.id]}
						<!-- Focused by script after a failed delete. It is not a control, so no focus ring. -->
						<p
							id={`queued-failed-${item.id}`}
							tabindex="-1"
							class="border-l-4 border-danger pl-3 font-semibold text-danger outline-none"
						>
							{failed[item.id]}
						</p>
					{/if}
					<div class="flex flex-wrap gap-3">
						{#if item.problem?.kind === 'invalid'}
							<Button
								size="sm"
								class="min-h-11"
								aria-describedby={summaryId}
								onclick={() => onfix(item)}
							>
								Fix and record again
							</Button>
						{/if}
						<Button
							variant="outline"
							size="sm"
							class="min-h-11"
							aria-describedby={summaryId}
							onclick={() => void remove(item.id)}
						>
							Delete
						</Button>
					</div>
				</AlertDescription>
			</Alert>
		{/each}
	</section>
{/if}
