<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CloudUploadIcon from '@lucide/svelte/icons/cloud-upload';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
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
		onfix
	}: {
		/** The queue to show. Tests pass their own. */
		queue?: OfflineQueue;
		/** Open the record form with this refused match, so the player can fix it. */
		onfix: (item: QueuedMatch) => void;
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
	/** Ids of refused matches whose delete failed. */
	let deleteFailed = $state<Record<string, boolean>>({});

	function sendNow() {
		if (!queue.sending) void queue.flush();
	}

	/** Delete a refused match. Focus never falls to the page: it goes to the notice that says why. */
	async function remove(id: string) {
		try {
			await queue.remove(id);
		} catch {
			deleteFailed[id] = true;
			await tick();
			document.getElementById(`queued-failed-${id}`)?.focus();
			return;
		}
		delete deleteFailed[id];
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
	<section aria-labelledby="queue-heading" class="grid gap-4 pt-4 pb-4">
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
		{#each queue.refused as item (item.id)}
			{@const summaryId = `queued-${item.id}`}
			<Alert variant="destructive" data-testid="queue-refused">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>This match wasn't recorded</AlertTitle>
				<AlertDescription class="grid gap-2">
					<p id={summaryId} class="text-secondary">{matchSummary(item)}</p>
					<ul class="grid gap-1">
						{#each problemLines(item) as line (line)}
							<li>{line}</li>
						{/each}
					</ul>
					{#if deleteFailed[item.id]}
						<!-- Focused by script after a failed delete. It is not a control, so no focus ring. -->
						<p
							id={`queued-failed-${item.id}`}
							tabindex="-1"
							class="border-l-4 border-danger pl-3 font-semibold text-danger outline-none"
						>
							{deleteFailedText}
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
