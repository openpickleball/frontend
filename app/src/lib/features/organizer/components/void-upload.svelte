<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import {
		ROUTES,
		type EventMatch,
		type OrganizerEvent,
		type UploadSummary
	} from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { inTrial, windowClosed } from '../change-window.js';
	import { TRY_AGAIN, TWO_FACTOR_LINK } from '../copy.js';
	import type { ChangeProblem } from '../event-match-problem.js';
	import {
		OWN_DISPUTES_LEFT,
		TRIAL_LEAVES_NONE,
		UPLOADS_CLOSED,
		VOID_UNKNOWN,
		VOID_UPLOAD,
		VOID_UPLOAD_TEXT
	} from '../upload-copy.js';
	import { voidable } from '../upload-rows.js';
	import type { VoidPoller } from '../void-poller.svelte.js';
	import VoidUploadDialog from './void-upload-dialog.svelte';

	/**
	 * "Void this upload", while there is something left to void and no void runs, or a sentence why
	 * it can't be. `poller` belongs to the page, which shows how far a void is.
	 * Display only: the backend decides.
	 */
	let {
		event,
		upload,
		matches,
		poller,
		onclosed
	}: {
		event: OrganizerEvent;
		upload: UploadSummary;
		matches: readonly EventMatch[];
		poller: VoidPoller;
		/** The dialog closed and the button may be gone, so the page moves focus. */
		onclosed: () => void;
	} = $props();

	let open = $state(false);
	/** Why the backend refused for good. The button would fail the same way. */
	let refused = $state.raw<ChangeProblem | null>(null);
	let refusedBox = $state<HTMLElement | null>(null);
	/** Holds focus while the state is read. */
	let box = $state<HTMLElement | null>(null);
	/** Whether `box` took focus since the last running void. */
	let waiting = $state(false);

	const running = $derived(poller.value?.status === 'running');
	const left = $derived(
		upload.status === 'pending' || matches.some((match) => match.status !== 'voided')
	);
	/** Not sure of the state, so another void may run. The button waits, also with an older one held. */
	const unknown = $derived(!poller.sure);
	const failed = $derived(unknown && ['error', 'not_found', 'mfa'].includes(poller.phase));
	const blocked = $derived.by(() => {
		if (windowClosed(event)) return UPLOADS_CLOSED;
		const trial = inTrial(event);
		if (upload.status === 'pending' || voidable(matches, trial).length > 0) return null;
		return trial ? TRIAL_LEAVES_NONE : OWN_DISPUTES_LEFT;
	});

	function onrefused(problem: ChangeProblem) {
		// Another void runs: read how far it is. The button comes back when it is over.
		if (problem.kind === 'stale') poller.readOther();
		else refused = problem;
	}

	function closed() {
		if (refusedBox) refusedBox.focus();
		else if (unknown && box) box.focus();
		else onclosed();
	}

	/** Try again goes away while it reads, so focus moves to the section. */
	function tryAgain() {
		box?.focus();
		poller.checkAgain();
	}

	// The section goes when a running void is found, and the focus it had goes with it.
	$effect(() => {
		if (!running || !untrack(() => waiting)) return;
		waiting = false;
		if (document.activeElement === document.body) onclosed();
	});
</script>

{#if left && !running}
	<Section title={VOID_UPLOAD}>
		<div bind:this={box} tabindex="-1" class="outline-none" onfocus={() => (waiting = true)}>
			{#if refused}
				<div class="grid max-w-md justify-items-start gap-4">
					<p bind:this={refusedBox} tabindex="-1" class="text-muted outline-none">{refused.text}</p>
					{#if refused.twoFactorLink}
						<Button
							variant="outline"
							class="max-w-full whitespace-normal"
							href={resolve(ROUTES.twoFactor)}
						>
							{TWO_FACTOR_LINK}
						</Button>
					{/if}
				</div>
			{:else if blocked}
				<p class="max-w-md text-muted">{blocked}</p>
			{:else if failed}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{VOID_UNKNOWN}</AlertTitle>
					<AlertAction>
						<Button variant="outline" size="sm" onclick={tryAgain}>
							{TRY_AGAIN}
						</Button>
					</AlertAction>
				</Alert>
			{:else}
				<div class="grid justify-items-start gap-4">
					<p class="max-w-md text-muted">{VOID_UPLOAD_TEXT}</p>
					{#if !unknown}
						<Button
							variant="outline"
							class="max-w-full whitespace-normal"
							onclick={() => (open = true)}
						>
							{VOID_UPLOAD}
						</Button>
					{/if}
				</div>
			{/if}
		</div>
	</Section>
{/if}

<!-- Outside the section, so a refusal stays on screen when the section goes. -->
<VoidUploadDialog
	bind:open
	{event}
	{upload}
	{matches}
	onstarted={(run) => poller.follow(run)}
	{onrefused}
	onclosed={closed}
/>
