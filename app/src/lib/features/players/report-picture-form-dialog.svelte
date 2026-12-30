<script lang="ts" generics="Reason extends string">
	import { onDestroy, tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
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
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		REPORT_DIALOG_TITLE,
		REPORT_OPEN_BUTTON,
		REPORT_REASON_LEGEND,
		REPORT_REASON_MISSING,
		REPORT_SENDING,
		REPORT_SEND_BUTTON,
		REPORT_SENT_TOAST,
		reportPictureProblem,
		type ReportPictureProblem
	} from './report-picture-copy.js';

	/**
	 * "Report picture": a button that opens a dialog with fixed reasons, sent to OPEN Moderators. A
	 * player's page and a club's use it. The backend decides whether the report counts: a picture that
	 * is gone or hidden answers 404, a second report 409.
	 */
	let {
		note,
		reasons,
		returnTo,
		alreadyReported,
		send
	}: {
		/** Said before the reasons: who gets the report, and who never learns of it. */
		note: string;
		/** In the order the dialog lists them. */
		reasons: readonly { value: Reason; label: string }[];
		/** Where Sign in comes back to. */
		returnTo: string;
		/** What a 409 says, when it isn't about a player. */
		alreadyReported?: string;
		/** Sends the report. It throws an `AppError`. */
		send: (reason: Reason) => Promise<unknown>;
	} = $props();

	const GROUP_ID = 'report-picture-reason';

	let open = $state(false);
	let reason = $state<Reason | ''>('');
	let missing = $state(false);
	let busy = $state(false);
	let problem = $state<ReportPictureProblem | null>(null);
	// Only the latest send on this page may clear the busy state, show an alert or the toast.
	let run = 0;
	onDestroy(() => run++);

	const group = $derived(fieldA11y({ id: GROUP_ID, error: missing ? REPORT_REASON_MISSING : '' }));
	const signInHref = $derived(`${resolve(ROUTES.login)}?next=${encodeURIComponent(returnTo)}`);

	// Each time it opens: no reason, no message.
	$effect.pre(() => {
		if (!open) return;
		reason = '';
		missing = false;
		problem = null;
	});

	/** The checked radio, or the first. */
	function focusGroup() {
		const radios = document.querySelectorAll<HTMLElement>(`#${GROUP_ID} [role="radio"]`);
		const checked = [...radios].find((r) => r.getAttribute('aria-checked') === 'true');
		(checked ?? radios[0])?.focus();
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
		const token = ++run;
		missing = false;
		problem = null;
		busy = true;
		try {
			await send(reason);
			if (token !== run) return;
			busy = false;
			open = false;
			toast(REPORT_SENT_TOAST);
		} catch (cause) {
			if (token !== run) return;
			busy = false;
			problem = reportPictureProblem(cause, alreadyReported);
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
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogTrigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm">
				<FlagIcon aria-hidden="true" />{REPORT_OPEN_BUTTON}
			</Button>
		{/snippet}
	</DialogTrigger>
	<DialogContent
		class="max-h-svh overflow-y-auto"
		onOpenAutoFocus={focusFirst}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
	>
		<form method="post" onsubmit={submit} novalidate class="grid gap-8">
			<DialogHeader>
				<DialogTitle>{REPORT_DIALOG_TITLE}</DialogTitle>
				<DialogDescription class="break-words">{note}</DialogDescription>
			</DialogHeader>

			<FieldSet>
				<FieldLegend id="{GROUP_ID}-legend" variant="label">{REPORT_REASON_LEGEND}</FieldLegend>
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
					{#each reasons as { value, label } (value)}
						<RadioGroupItem
							{value}
							class="justify-start rounded-2xl py-2 text-left whitespace-normal"
						>
							{label}
						</RadioGroupItem>
					{/each}
				</RadioGroup>
				{#if missing}
					<FieldError id={group.errorId}>{REPORT_REASON_MISSING}</FieldError>
				{/if}
			</FieldSet>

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
					{busy ? REPORT_SENDING : REPORT_SEND_BUTTON}
				</Button>
			</DialogFooter>
		</form>
	</DialogContent>
</Dialog>
