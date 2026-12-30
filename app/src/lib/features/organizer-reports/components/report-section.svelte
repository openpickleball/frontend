<script lang="ts" generics="Reason extends string">
	import { onDestroy, tick, type Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { resolve } from '$app/paths';
	import { isAppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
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
		REASON_LEGEND,
		REASON_MISSING,
		SENDING,
		SEND_BUTTON,
		SENT_TOAST,
		reportProblem,
		type ReportProblem,
		type ReportState,
		type ReportTexts
	} from '../copy.js';
	import { rememberReportState, reportStateOf } from '../state.svelte.js';

	/**
	 * A section with one sentence and a button that opens a report dialog: one fixed reason, then sent.
	 * After a final answer (201, 409 or 404) the section says where things stand instead, for the rest
	 * of the visit. The caller gives the texts and the send.
	 */
	let {
		id,
		about,
		texts,
		returnTo,
		send,
		subject,
		more
	}: {
		/** The start of the ids here, for one kind of report. */
		id: string;
		/** What the page shows, for the kept answer. Another one starts afresh. */
		about: string;
		texts: ReportTexts<Reason>;
		/** Where Sign in comes back to. */
		returnTo: string;
		/** Sends the report. It throws an `AppError`. */
		send: (reason: Reason) => Promise<unknown>;
		/** The line under the dialog's title: what the report is about. */
		subject: Snippet;
		/** Something else to report here. It stays after a final answer. */
		more?: Snippet;
	} = $props();

	const STATE_ID = $derived(`${id}-state`);
	const GROUP_ID = $derived(`${id}-reason`);

	const answer = $derived(reportStateOf(session.email, about));

	let open = $state(false);
	let reason = $state<Reason | ''>('');
	let missing = $state(false);
	let busy = $state(false);
	let problem = $state<ReportProblem | null>(null);
	// Set when a final answer closes the open dialog: its button is gone, so focus goes to the text.
	let settled = false;
	// Counts sends and changes of `about`. Only the latest send on this page may show the toast, clear
	// the busy state or show an alert. An older one (the player went to another page, even if they
	// came back) still keeps its final answer for what it was sent about.
	let run = 0;
	let destroyed = false;
	onDestroy(() => {
		run++;
		destroyed = true;
	});

	const group = $derived(fieldA11y({ id: GROUP_ID, error: missing ? REASON_MISSING : '' }));
	const signInHref = $derived(`${resolve(ROUTES.login)}?next=${encodeURIComponent(returnTo)}`);

	// Each time it opens: no reason, no error.
	$effect.pre(() => {
		if (!open) return;
		reason = '';
		missing = false;
		problem = null;
	});

	// A page can read the same club or match again and pass a new object's code. A derived value only
	// tells the effect below when the text of the code differs.
	const shown = $derived(about);
	// Another page: this one's dialog and its answer are not that one's.
	$effect.pre(() => {
		void shown;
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
		const sentAbout = about;
		const token = ++run;
		const current = () => token === run;
		missing = false;
		problem = null;
		busy = true;
		let outcome: ReportState | null;
		try {
			await send(reason);
			outcome = 'sent';
		} catch (cause) {
			outcome = outcomeOf(cause);
			if (!outcome && current()) problem = reportProblem(cause);
		} finally {
			if (current()) busy = false;
		}
		if (!outcome) return;
		// A final answer for what is on screen replaces the button, and with it any open dialog,
		// whichever send it came from. So the dialog closes and focus moves to the section text.
		if (!destroyed && about === sentAbout && open) {
			settled = true;
			open = false;
		}
		if (email) rememberReportState(email, sentAbout, outcome);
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

<Section title={texts.title}>
	{#if answer}
		<p id={STATE_ID} tabindex="-1" class="max-w-md text-muted outline-none">
			{texts.states[answer]}
		</p>
	{:else}
		<div class="grid justify-items-start gap-4">
			<p class="max-w-md text-muted">{texts.text}</p>
			<Dialog bind:open={() => open, setOpen}>
				<DialogTrigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline">{texts.button}</Button>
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
							<DialogTitle>{texts.dialogTitle}</DialogTitle>
							<DialogDescription>{@render subject()}</DialogDescription>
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
								{#each texts.reasons as { value, label } (value)}
									<RadioGroupItem
										{value}
										class="justify-start rounded-2xl py-2 text-left whitespace-normal"
									>
										{label}
									</RadioGroupItem>
								{/each}
							</RadioGroup>
							{#if missing}
								<FieldError id={group.errorId}>{REASON_MISSING}</FieldError>
							{/if}
						</FieldSet>

						<p class="max-w-md text-base text-muted">{texts.note}</p>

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
	{#if more}
		<div class="mt-4">{@render more()}</div>
	{/if}
</Section>
