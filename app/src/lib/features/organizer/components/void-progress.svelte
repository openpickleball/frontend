<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import type { OrganizerEvent, UploadVoid } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { windowClosed } from '../change-window.js';
	import { CHECK_AGAIN, UPLOAD_ANCHOR } from '../copy.js';
	import type { PollerPhase } from '../poller.svelte.js';
	import {
		CORRECTED_STAND,
		UPLOAD_NOW,
		VOIDING,
		VOID_READ_ERROR,
		VOID_STALLED,
		leftAsIs,
		matchesVoided,
		voidDone,
		voidFinished,
		voidedBefore
	} from '../upload-copy.js';
	import { formatWhen } from '../verification-format.js';

	/** How far the void of an upload is, whoever started it, and what it did once it has finished. */
	let {
		event,
		run,
		phase,
		sure,
		oncheck,
		ref = $bindable(null)
	}: {
		event: OrganizerEvent;
		run: UploadVoid;
		phase: PollerPhase;
		/** False when another void may run by now, so nothing may say that a file can be uploaded. */
		sure: boolean;
		oncheck: () => void;
		/** Takes focus when a void starts. */
		ref?: HTMLDivElement | null;
	} = $props();

	const stopped = $derived(
		phase === 'stalled' ? VOID_STALLED : phase === 'following' ? null : VOID_READ_ERROR
	);

	/** Check again goes away while it reads, so focus moves to the box. */
	function check() {
		ref?.focus();
		oncheck();
	}
</script>

<div bind:this={ref} tabindex="-1" class="mt-8 outline-none" data-testid="void-progress">
	{#if run.status === 'running'}
		<Alert>
			<Spinner />
			<AlertTitle>{VOIDING}</AlertTitle>
			<AlertDescription>
				<p>{voidDone(run.voided + run.alreadyVoided + run.refused, run.total)}</p>
				{#if stopped}<p class="mt-2 max-w-md">{stopped}</p>{/if}
			</AlertDescription>
			{#if stopped}
				<AlertAction>
					<Button variant="outline" size="sm" onclick={check}>{CHECK_AGAIN}</Button>
				</AlertAction>
			{/if}
		</Alert>
	{:else}
		<Alert>
			<CircleCheckIcon aria-hidden="true" />
			<AlertTitle>{voidFinished(formatWhen(run.finishedAt ?? run.createdAt))}</AlertTitle>
			<AlertDescription class="grid max-w-md gap-2">
				<p>{matchesVoided(run.voided)}</p>
				{#if run.alreadyVoided > 0}<p>{voidedBefore(run.alreadyVoided)}</p>{/if}
				{#if run.refused > 0}<p>{leftAsIs(run.refused)}</p>{/if}
				{#if run.correctedMatches.length > 0}
					<p>{CORRECTED_STAND}</p>
					<ul class="grid gap-1">
						{#each run.correctedMatches as match (match)}
							<li>
								<Button
									variant="link"
									size="inline"
									href={resolve('/organizer/events/[code]/matches/[match]', {
										code: event.code,
										match
									})}
								>
									{match}
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
				{#if sure && !windowClosed(event)}
					<p>
						{UPLOAD_NOW[0]}
						<Button
							variant="link"
							size="inline"
							href="{resolve('/organizer/events/[code]', { code: event.code })}#{UPLOAD_ANCHOR}"
						>
							{UPLOAD_NOW[1]}
						</Button>
						{UPLOAD_NOW[2]}
					</p>
				{/if}
			</AlertDescription>
		</Alert>
	{/if}
</div>
