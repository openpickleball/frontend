<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { isAppError } from '#lib/api/index.js';
	import { resolve } from '$app/paths';
	import { session } from '#lib/features/auth/index.js';
	import type { Match, MatchCode } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { FieldError, FieldLegend, FieldSet, fieldA11y } from '#lib/ui/field/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { RadioGroup, RadioGroupItem } from '#lib/ui/radio-group/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { findOrganizerVoidDispute, resolveDispute, resolveVoidDispute } from '../services.js';
	import {
		CANT_SETTLE_CORRECTION,
		OUTCOME_LABELS,
		OUTCOME_LEGEND,
		OUTCOME_MEANS,
		OUTCOME_MISSING,
		OUTCOME_ORDER,
		REASON_LABEL,
		REASON_MAX_LENGTH,
		REASON_MISSING,
		REASON_NOTE,
		RECORD_RIGHT_RESULT,
		RESTORE_NEEDS_CONSENT,
		SENDING,
		SEND_SETTLE,
		SETTLE_TITLE,
		VOID_OUTCOME_ORDER,
		settleProblem,
		type SettleOutcome,
		type SettleProblem
	} from '../settle.js';

	/**
	 * The "Confirm or void" dialog of the match page's "Settle this dispute" section, or "Keep or
	 * restore" for a disputed void: a required choice and a required reason. A 409 or a 404 closes it
	 * and goes to `onrefused`, since the page has to change. Any other failure stays in the dialog,
	 * with what was entered, and so does a refused restore whose dispute is still open.
	 * Display only: the backend decides who may settle.
	 */
	let {
		open = $bindable(false),
		code,
		voided = false,
		onsettled,
		onrefused,
		onclosed
	}: {
		open?: boolean;
		/** The match to settle. */
		code: MatchCode;
		/** The match is voided, and the dispute is of its void. */
		voided?: boolean;
		/** The backend settled it. */
		onsettled: (match: Match, outcome: SettleOutcome) => void;
		/** A 409 (no longer disputed) or a 404 (can't settle). The dialog is closing. */
		onrefused: (problem: SettleProblem) => void;
		/** The dialog closed after `onrefused`, so the page can move focus. */
		onclosed?: () => void;
	} = $props();

	const GROUP_ID = 'settle-outcome';
	const REASON_ID = 'settle-reason';

	let outcome = $state<SettleOutcome | ''>('');
	let reason = $state('');
	let outcomeError = $state('');
	let reasonError = $state('');
	let busy = $state(false);
	let problem = $state<SettleProblem | null>(null);
	let problemBox = $state<HTMLDivElement | null>(null);
	// Set when an answer closes the dialog: its trigger may be gone, so the page takes focus.
	let answered = false;
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	const group = $derived(fieldA11y({ id: GROUP_ID, error: outcomeError }));
	const field = $derived(
		fieldA11y({ id: REASON_ID, error: reasonError, hint: REASON_NOTE, keepHint: true })
	);

	// Each time it opens: nothing chosen, no errors.
	$effect.pre(() => {
		if (!open) return;
		outcome = '';
		reason = '';
		outcomeError = '';
		reasonError = '';
		problem = null;
	});

	/** The checked radio, or the first. */
	function focusGroup() {
		const radios = document.querySelectorAll<HTMLElement>(`#${GROUP_ID} [role="radio"]`);
		const checked = [...radios].find((r) => r.getAttribute('aria-checked') === 'true');
		(checked ?? radios[0])?.focus();
	}

	const send = (chosen: SettleOutcome, text: string): Promise<Match> =>
		chosen === 'upheld' || chosen === 'restored'
			? resolveVoidDispute(code, chosen, text)
			: resolveDispute(code, chosen, text);

	/**
	 * A restore's 404 means that the member may not settle it, or that a Club's consent is missing.
	 * With the consent missing the dispute is still in the member's list.
	 */
	async function refusedRestore(found: SettleProblem): Promise<SettleProblem> {
		try {
			const listed = await findOrganizerVoidDispute(code);
			return listed ? { kind: 'other', text: RESTORE_NEEDS_CONSENT } : found;
		} catch {
			return { kind: 'other', text: CANT_SETTLE_CORRECTION };
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		const text = reason.trim();
		outcomeError = outcome ? '' : OUTCOME_MISSING;
		reasonError = text ? '' : REASON_MISSING;
		problem = null;
		if (!outcome || !text) {
			await tick();
			if (!outcome) focusGroup();
			else document.getElementById(REASON_ID)?.focus();
			return;
		}
		const chosen = outcome;
		// An answer for an account that has since signed out says nothing to the one signed in now.
		const sentBy = session.email;
		const gone = () => destroyed || session.email !== sentBy;
		busy = true;
		try {
			const match = await send(chosen, text);
			if (gone()) return;
			answered = true;
			open = false;
			onsettled(match, chosen);
		} catch (cause) {
			if (gone()) return;
			let found = settleProblem(
				cause,
				chosen === 'restored' ? 'restore' : chosen === 'upheld' ? 'uphold' : 'resolve'
			);
			if (chosen === 'restored' && found.kind === 'not_found') {
				found = await refusedRestore(found);
				if (gone()) return;
			}
			if (found.kind !== 'other') {
				answered = true;
				open = false;
				onrefused(found);
				return;
			}
			if (!found.reasons && isAppError(cause) && cause.kind === 'validation') {
				// A 422 goes on its field, or says what it says.
				reasonError = cause.fields.reason?.[0] ?? '';
				outcomeError = cause.fields.outcome?.[0] ?? '';
				if (reasonError || outcomeError) {
					await tick();
					if (outcomeError) focusGroup();
					else document.getElementById(REASON_ID)?.focus();
					return;
				}
				problem = { kind: 'other', text: cause.message };
			} else {
				problem = found;
			}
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

	function focusFirst(openEvent: Event) {
		openEvent.preventDefault();
		focusGroup();
	}

	function afterClose(closeEvent: Event) {
		if (!answered) return;
		answered = false;
		closeEvent.preventDefault();
		onclosed?.();
	}
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogContent
		class="max-h-svh overflow-y-auto"
		onOpenAutoFocus={focusFirst}
		onCloseAutoFocus={afterClose}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
	>
		<form method="post" onsubmit={submit} novalidate class="grid gap-8">
			<DialogHeader>
				<DialogTitle>{SETTLE_TITLE}</DialogTitle>
			</DialogHeader>

			<FieldSet>
				<FieldLegend id="{GROUP_ID}-legend" variant="label">{OUTCOME_LEGEND}</FieldLegend>
				<RadioGroup
					id={GROUP_ID}
					name="outcome"
					orientation="vertical"
					aria-labelledby="{GROUP_ID}-legend"
					required
					{...group.attrs}
					bind:value={outcome}
					class="grid w-full gap-1 rounded-3xl"
				>
					{#each voided ? VOID_OUTCOME_ORDER : OUTCOME_ORDER as value (value)}
						<RadioGroupItem
							{value}
							class="grid justify-start justify-items-start gap-1 rounded-2xl py-2 text-left whitespace-normal"
						>
							<span>{OUTCOME_LABELS[value]}</span>
							<!-- No color of its own: it follows the option, which changes when it is chosen. -->
							<span class="text-sm font-normal">{OUTCOME_MEANS[value]}</span>
						</RadioGroupItem>
					{/each}
				</RadioGroup>
				{#if outcomeError}
					<FieldError id={group.errorId}>{outcomeError}</FieldError>
				{/if}
			</FieldSet>

			<div class="grid gap-2">
				<Label for={REASON_ID}>{REASON_LABEL}</Label>
				<textarea
					id={REASON_ID}
					name="reason"
					bind:value={reason}
					maxlength={REASON_MAX_LENGTH}
					rows="4"
					required
					{...field.attrs}
					class="min-h-32 w-full rounded-3xl border border-field bg-surface px-5 py-3 text-base text-secondary transition-colors placeholder:text-faint hover:border-muted aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger aria-invalid:ring-inset"
				></textarea>
				<p id={field.hintId} class="max-w-md text-base text-muted">{REASON_NOTE}</p>
				{#if reasonError}
					<FieldError id={field.errorId}>{reasonError}</FieldError>
				{/if}
			</div>

			{#if problem}
				<Alert variant="destructive" bind:ref={problemBox} tabindex={-1}>
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem.text}</AlertTitle>
					{#if problem.reasons}
						<AlertDescription>
							<ul class="grid gap-1">
								{#each problem.reasons as text (text)}
									<li>{text}</li>
								{/each}
							</ul>
						</AlertDescription>
					{/if}
					{#if problem.correct}
						<AlertAction>
							<Button
								variant="outline"
								size="sm"
								href={resolve('/matches/[code]/settle', { code })}
							>
								{RECORD_RIGHT_RESULT}
							</Button>
						</AlertAction>
					{/if}
				</Alert>
			{/if}

			<DialogFooter>
				<Button variant="outline" aria-disabled={busy} onclick={() => setOpen(false)}>
					Cancel
				</Button>
				<Button type="submit" aria-disabled={busy} aria-busy={busy}>
					{#if busy}<Spinner />{/if}
					{busy ? SENDING : SEND_SETTLE}
				</Button>
			</DialogFooter>
		</form>
	</DialogContent>
</Dialog>
