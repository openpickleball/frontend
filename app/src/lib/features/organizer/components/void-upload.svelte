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
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { inTrial, windowClosed } from '../change-window.js';
	import { TRY_AGAIN, TWO_FACTOR_LINK } from '../copy.js';
	import type { ChangeProblem } from '../event-match-problem.js';
	import {
		OWN_DISPUTES_LEFT,
		TRIAL_LEAVES_NONE,
		UPLOADS_CLOSED,
		VOID_CHECKING,
		VOID_UNKNOWN,
		VOID_UPLOAD,
		VOID_UPLOAD_TEXT
	} from '../upload-copy.js';
	import { voidable } from '../upload-rows.js';
	import type { VoidPoller } from '../void-poller.svelte.js';
	import VoidUploadDialog from './void-upload-dialog.svelte';

	/**
	 * "Void this upload", while there is something left to void and no void runs, or a sentence why
	 * it can't be. Also whether the void's state could not be read, with nothing left to void too.
	 * `poller` decides that, and belongs to the page, which shows how far a void is.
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
	/** A send of the dialog, open or just closed, may have started a void. */
	let unclear = $state(false);
	let button = $state<HTMLElement | null>(null);
	/** Why the backend refused for good. The button would fail the same way. */
	let refused = $state.raw<ChangeProblem | null>(null);
	let refusedBox = $state<HTMLElement | null>(null);
	/** Holds focus while the state is read. */
	let box = $state<HTMLElement | null>(null);
	/** Whether `box` took focus since the section last went. */
	let waiting = $state(false);

	const running = $derived(poller.value?.status === 'running');
	const left = $derived(
		upload.status === 'pending' || matches.some((match) => match.status !== 'voided')
	);
	/** A failed read shows here, also with nothing left to void. A running void has its own words. */
	const shown = $derived(!running && (left || poller.unread));
	const blocked = $derived.by(() => {
		if (windowClosed(event)) return UPLOADS_CLOSED;
		const trial = inTrial(event);
		if (upload.status === 'pending' || voidable(matches, trial).length > 0) return null;
		return trial ? TRIAL_LEAVES_NONE : OWN_DISPUTES_LEFT;
	});

	function openDialog() {
		unclear = false;
		open = true;
	}

	function onrefused(problem: ChangeProblem) {
		// Another void runs: read how far it is. The button comes back when it is over.
		if (problem.kind === 'stale') poller.readAfresh();
		else refused = problem;
	}

	/** The void may have started. Reads it at once, whatever happens to the dialog. */
	function onunclear() {
		unclear = true;
		poller.readAfresh();
	}

	function closed() {
		if (refusedBox) refusedBox.focus();
		else if (!poller.sure && box) box.focus();
		else if (unclear && button) button.focus();
		else onclosed();
	}

	/** Try again goes away while it reads, so focus moves to the section. */
	function tryAgain() {
		box?.focus();
		poller.checkAgain();
	}

	// The section can go after a read, and the focus it had goes with it.
	$effect(() => {
		if (shown || !untrack(() => waiting)) return;
		waiting = false;
		if (document.activeElement === document.body) onclosed();
	});
</script>

{#if shown}
	<Section title={VOID_UPLOAD}>
		<div
			bind:this={box}
			tabindex="-1"
			class="grid gap-4 outline-none"
			onfocus={() => (waiting = true)}
		>
			{#if poller.unread}
				{#if poller.phase === 'loading'}
					<LoadingState label={VOID_CHECKING} />
				{:else}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{VOID_UNKNOWN}</AlertTitle>
						<AlertAction>
							<Button variant="outline" size="sm" onclick={tryAgain}>{TRY_AGAIN}</Button>
						</AlertAction>
					</Alert>
				{/if}
			{/if}
			{#if !left}
				<!-- Only the failed read above. -->
			{:else if refused}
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
			{:else if !poller.unread}
				<div class="grid justify-items-start gap-4">
					<p class="max-w-md text-muted">{VOID_UPLOAD_TEXT}</p>
					{#if poller.sure}
						<Button
							variant="outline"
							class="max-w-full whitespace-normal"
							bind:ref={button}
							onclick={openDialog}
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
	mayRun={unclear && !poller.sure}
	moot={running || (poller.sure && (!left || blocked !== null))}
	onstarted={(run) => poller.follow(run)}
	{onrefused}
	{onunclear}
	onclosed={closed}
/>
