<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { resolve } from '$app/paths';
	import { isAppError } from '#lib/api/index.js';
	import { ROUTES, type MatchCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle,
		DialogTrigger
	} from '#lib/ui/dialog/index.js';
	import { FieldError, FieldLegend, FieldSet, fieldA11y } from '#lib/ui/field/index.js';
	import { RadioGroup, RadioGroupItem } from '#lib/ui/radio-group/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		DIALOG_TITLE,
		OPEN_BUTTON,
		REASON_LABELS,
		REASON_LEGEND,
		REASON_MISSING,
		REASON_ORDER,
		REPORT_NOTE,
		SECTION_TEXT,
		SECTION_TITLE,
		SENDING,
		SEND_BUTTON,
		SENT_TOAST,
		STATE_TEXT,
		reportProblem,
		type ReportProblem,
		type ReportState
	} from '../copy.js';
	import { reportOrganizer, type OrganizerReportReason } from '../services.js';
	import { rememberReportState, reportStateOf } from '../state.svelte.js';

	/**
	 * The match page's "Event organizer" section: one sentence and a button that opens the report
	 * dialog. It shows the Event's name only. The organizer is never named, and its code is only
	 * sent, never shown. After a final answer (201, 409 or 404) the section says where things stand
	 * instead, for the rest of the visit to this match.
	 */
	let {
		event,
		matchCode
	}: {
		/** The match's Event: its name, and its organizer's code to send the report to. */
		event: { name: string; organizer: string };
		/** The match the page shows, for the sign-in link and the kept answer. */
		matchCode: MatchCode;
	} = $props();

	const STATE_ID = 'report-organizer-state';
	const GROUP_ID = 'report-organizer-reason';

	const answer = $derived(reportStateOf(session.email, matchCode));

	let open = $state(false);
	let reason = $state<OrganizerReportReason | ''>('');
	let missing = $state(false);
	let busy = $state(false);
	let problem = $state<ReportProblem | null>(null);
	// Set when a final answer closes the open dialog: its button is gone, so focus goes to the text.
	let settled = false;
	// Counts sends and match changes. Only the latest send on this page may show the toast, clear
	// the busy state or show an alert. An older one (the player went to another match, even if they
	// came back) still keeps its final answer for the match it was sent from.
	let run = 0;
	let destroyed = false;
	onDestroy(() => {
		run++;
		destroyed = true;
	});

	const group = $derived(fieldA11y({ id: GROUP_ID, error: missing ? REASON_MISSING : '' }));
	const signInHref = $derived(
		`${resolve(ROUTES.login)}?next=${encodeURIComponent(resolve('/matches/[code]', { code: matchCode }))}`
	);

	// Each time it opens: no reason, no error.
	$effect.pre(() => {
		if (!open) return;
		reason = '';
		missing = false;
		problem = null;
	});

	// Another match: this one's dialog and its answer are not that match's.
	$effect.pre(() => {
		void matchCode;
		run++;
		open = false;
		busy = false;
		settled = false;
	});

	/** The checked radio, or the first. */
	function focusGroup() {
		const radios = document.querySelectorAll<HTMLElement>(`#${GROUP_ID} [role="radio"]`);
		const checked = [...radios].find((r) => r.getAttribute('aria-checked') === 'true');
		(checked ?? radios[0])?.focus();
	}

	function outcomeOf(cause: unknown): ReportState | null {
		if (!isAppError(cause)) return null;
		if (cause.kind === 'conflict') return 'exists';
		if (cause.kind === 'not_found') return 'unavailable';
		return null;
	}

	async function submit(submitEvent: SubmitEvent) {
		submitEvent.preventDefault();
		if (busy) return;
		if (!reason) {
			missing = true;
			await tick();
			focusGroup();
			return;
		}
		const email = session.email;
		const sentFrom = matchCode;
		const token = ++run;
		const current = () => token === run;
		missing = false;
		problem = null;
		busy = true;
		let outcome: ReportState | null;
		try {
			await reportOrganizer(event.organizer, reason);
			outcome = 'sent';
		} catch (cause) {
			outcome = outcomeOf(cause);
			if (!outcome && current()) problem = reportProblem(cause);
		} finally {
			if (current()) busy = false;
		}
		if (!outcome) return;
		// A final answer for the match on screen replaces the button, and with it any open dialog,
		// whichever send it came from. So the dialog closes and focus moves to the section text.
		if (!destroyed && matchCode === sentFrom && open) {
			settled = true;
			open = false;
		}
		if (email) rememberReportState(email, sentFrom, outcome);
		if (current() && outcome === 'sent') toast(SENT_TOAST);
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

	async function afterClose(closeEvent: Event) {
		if (!settled) return;
		settled = false;
		closeEvent.preventDefault();
		await tick();
		document.getElementById(STATE_ID)?.focus();
	}
</script>

<Section title={SECTION_TITLE}>
	{#if answer}
		<p id={STATE_ID} tabindex="-1" class="max-w-md text-muted outline-none">{STATE_TEXT[answer]}</p>
	{:else}
		<div class="grid justify-items-start gap-4">
			<p class="max-w-md text-muted">{SECTION_TEXT}</p>
			<Dialog bind:open={() => open, setOpen}>
				<DialogTrigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline">{OPEN_BUTTON}</Button>
					{/snippet}
				</DialogTrigger>
				<DialogContent
					class="max-h-svh overflow-y-auto"
					onOpenAutoFocus={focusFirst}
					onCloseAutoFocus={afterClose}
					onEscapeKeydown={holdWhileBusy}
					onInteractOutside={holdWhileBusy}
				>
					<form method="post" onsubmit={submit} novalidate class="grid gap-8">
						<DialogHeader>
							<DialogTitle>{DIALOG_TITLE}</DialogTitle>
							<DialogDescription>
								Event: <span class="break-words text-secondary">{event.name}</span>
							</DialogDescription>
						</DialogHeader>

						<FieldSet>
							<FieldLegend id="{GROUP_ID}-legend" variant="label">{REASON_LEGEND}</FieldLegend>
							<RadioGroup
								id={GROUP_ID}
								name="reason"
								orientation="vertical"
								aria-labelledby="{GROUP_ID}-legend"
								required
								{...group.attrs}
								bind:value={reason}
								class="grid w-full gap-1 rounded-3xl"
							>
								{#each REASON_ORDER as value (value)}
									<RadioGroupItem
										{value}
										class="justify-start rounded-2xl py-2 text-left whitespace-normal"
									>
										{REASON_LABELS[value]}
									</RadioGroupItem>
								{/each}
							</RadioGroup>
							{#if missing}
								<FieldError id={group.errorId}>{REASON_MISSING}</FieldError>
							{/if}
						</FieldSet>

						<p class="max-w-md text-base text-muted">{REPORT_NOTE}</p>

						{#if problem}
							<Alert variant="destructive">
								<CircleAlertIcon aria-hidden="true" />
								<AlertTitle>{problem.text}</AlertTitle>
								{#if problem.signIn}
									<AlertDescription>
										<Button variant="link" size="inline" href={signInHref}>Sign in</Button>
									</AlertDescription>
								{/if}
							</Alert>
						{/if}

						<DialogFooter>
							<Button variant="outline" aria-disabled={busy} onclick={() => setOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" aria-disabled={busy} aria-busy={busy}>
								{#if busy}<Spinner />{/if}
								{busy ? SENDING : SEND_BUTTON}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	{/if}
</Section>
