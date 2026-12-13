<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { isAppError } from '#lib/api/index.js';
	import { ROUTES, type Match, type MatchCode } from '#lib/domain/index.js';
	import { ReauthCancelled, session } from '#lib/features/auth/index.js';
	import {
		REASON_MISSING_MESSAGE,
		SETTLE_REASON_MAX_LENGTH,
		SETTLE_REASON_NOTE
	} from '#lib/features/record-match/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { FieldError, fieldA11y } from '#lib/ui/field/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { TWO_FACTOR_LINK } from '../copy.js';
	import {
		REASON_LABEL,
		SENDING,
		VOID_DIALOG_TITLE,
		VOID_MEANS,
		VOID_SUBMIT
	} from '../event-match-copy.js';
	import { changeProblem, type ChangeProblem } from '../event-match-problem.js';
	import { AccountChanged, voidEventMatch } from '../services.js';

	/**
	 * Voids a match of an Event, with a reason that is kept for good. A refusal stays here, next to
	 * the reason. When sending again would fail the same way, the dialog can only be closed.
	 * Display only: the backend decides who may void a match.
	 */
	let {
		open = $bindable(false),
		code,
		onvoided,
		onrefused,
		onclosed
	}: {
		open?: boolean;
		code: MatchCode;
		/** The backend voided it. The dialog is closing. */
		onvoided: (match: Match) => void;
		/** Sending again would fail the same way. The dialog stays open and says why. */
		onrefused: (problem: ChangeProblem) => void;
		/** The dialog closed after either, so the button that opened it may be gone. */
		onclosed: () => void;
	} = $props();

	const REASON_ID = 'void-reason';

	let reason = $state('');
	let reasonError = $state('');
	let busy = $state(false);
	let problem = $state<ChangeProblem | null>(null);
	let problemBox = $state<HTMLDivElement | null>(null);
	let voided = false;
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	const over = $derived(problem !== null && problem.kind !== 'retry');
	const field = $derived(
		fieldA11y({ id: REASON_ID, error: reasonError, hint: SETTLE_REASON_NOTE, keepHint: true })
	);

	// Each time it opens: no reason, no errors.
	$effect.pre(() => {
		if (!open) return;
		reason = '';
		reasonError = '';
		problem = null;
		voided = false;
	});

	async function refuseReason(message: string) {
		reasonError = message;
		await tick();
		document.getElementById(REASON_ID)?.focus();
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || over) return;
		const text = reason.trim();
		reasonError = '';
		problem = null;
		if (!text) return refuseReason(REASON_MISSING_MESSAGE);
		const sentBy = session.email;
		const gone = () => destroyed || session.email !== sentBy;
		busy = true;
		try {
			const match = await voidEventMatch(code, text);
			if (gone()) return;
			voided = true;
			open = false;
			onvoided(match);
		} catch (cause) {
			if (gone() || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			const onReason = isAppError(cause) ? cause.fields.reason?.[0] : undefined;
			if (onReason) return await refuseReason(onReason);
			problem = changeProblem(cause, 'change');
			if (over) onrefused(problem);
			await tick();
			problemBox?.focus();
		} finally {
			busy = false;
		}
	}

	/** No way out while a send is in flight: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (busy) blocked.preventDefault();
	}

	function focusReason(event: Event) {
		event.preventDefault();
		document.getElementById(REASON_ID)?.focus();
	}

	function afterClose(event: Event) {
		if (!voided && !over) return;
		event.preventDefault();
		onclosed();
	}
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogContent
		class="max-h-svh overflow-y-auto"
		onOpenAutoFocus={focusReason}
		onCloseAutoFocus={afterClose}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
	>
		<form method="post" onsubmit={submit} novalidate class="grid gap-8">
			<DialogHeader>
				<DialogTitle>{VOID_DIALOG_TITLE}</DialogTitle>
				<DialogDescription>{VOID_MEANS}</DialogDescription>
			</DialogHeader>

			<div class="grid gap-2">
				<Label for={REASON_ID}>{REASON_LABEL}</Label>
				<textarea
					id={REASON_ID}
					name="reason"
					bind:value={reason}
					maxlength={SETTLE_REASON_MAX_LENGTH}
					rows="4"
					required
					readonly={over}
					{...field.attrs}
					class="min-h-32 w-full rounded-3xl border border-field bg-surface px-5 py-3 text-base text-secondary transition-colors placeholder:text-faint hover:border-muted aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-inset"
				></textarea>
				<p id={field.hintId} class="max-w-md text-base text-muted">{SETTLE_REASON_NOTE}</p>
				{#if reasonError}
					<FieldError id={field.errorId}>{reasonError}</FieldError>
				{/if}
			</div>

			{#if problem}
				<Alert variant="destructive" bind:ref={problemBox} tabindex={-1}>
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem.text}</AlertTitle>
					{#if problem.twoFactorLink}
						<AlertAction>
							<Button variant="outline" size="sm" href={resolve(ROUTES.twoFactor)}>
								{TWO_FACTOR_LINK}
							</Button>
						</AlertAction>
					{/if}
				</Alert>
			{/if}

			<DialogFooter>
				<Button variant="outline" aria-disabled={busy} onclick={() => setOpen(false)}>
					{over ? 'Close' : 'Cancel'}
				</Button>
				{#if !over}
					<Button type="submit" aria-disabled={busy} aria-busy={busy}>
						{#if busy}<Spinner />{/if}
						{busy ? SENDING : VOID_SUBMIT}
					</Button>
				{/if}
			</DialogFooter>
		</form>
	</DialogContent>
</Dialog>
