<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import type { AppError } from '#lib/api/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button, type ButtonVariant } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError } from '../forms.js';
	import type { FormProblem } from '../form.svelte.js';
	import { PASSKEY_CANCELLED, passkeyErrorMessage } from '../webauthn.js';

	/**
	 * The shared "Use a passkey" button. It runs `run` once at a time (a second press while it
	 * runs does nothing). `busy` is bindable, so a form can hold its other actions while the
	 * passkey runs, and `blocked` holds the button while one of them runs. It shows what went wrong below it: the browser's failure in plain words
	 * (a cancel is not an error), or `problemOf` for an error from the backend.
	 */
	let {
		id,
		label = 'Use a passkey',
		busyLabel = 'Waiting for your passkey…',
		variant = 'default',
		run,
		problemOf = (error: AppError) => ({ title: error.message }),
		or = false,
		busy = $bindable(false),
		blocked = false
	}: {
		id: string;
		label?: string;
		busyLabel?: string;
		variant?: ButtonVariant;
		run: () => Promise<void>;
		problemOf?: (error: AppError) => FormProblem;
		/** Show an "or" line below, before another way to do the same. */
		or?: boolean;
		/** True while the passkey runs. */
		busy?: boolean;
		/** Another action of the same form is running: pressing does nothing. */
		blocked?: boolean;
	} = $props();

	let problem = $state<(FormProblem & { cancelled: boolean }) | null>(null);

	async function use() {
		if (busy || blocked) return;
		busy = true;
		problem = null;
		try {
			await run();
		} catch (cause) {
			const message = passkeyErrorMessage(cause);
			problem = message
				? { title: message, cancelled: message === PASSKEY_CANCELLED }
				: { ...problemOf(asAppError(cause)), cancelled: false };
		} finally {
			busy = false;
		}
	}
</script>

<div class="grid gap-4">
	<Button
		{id}
		type="button"
		{variant}
		onclick={use}
		aria-disabled={busy || blocked}
		aria-busy={busy}
		class="w-full whitespace-normal"
	>
		{#if busy}<Spinner />{:else}<KeyRoundIcon aria-hidden="true" />{/if}
		{busy ? busyLabel : label}
	</Button>
	{#if problem}
		<Alert variant={problem.cancelled ? 'default' : 'destructive'}>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{problem.title}</AlertTitle>
			{#if problem.detail}
				<AlertDescription>{problem.detail}</AlertDescription>
			{/if}
			{#if problem.link}
				<AlertAction>
					<Button variant="link" href={problem.link.href} class="min-h-10 px-0 text-sm">
						{problem.link.label}
					</Button>
				</AlertAction>
			{/if}
		</Alert>
	{/if}
	{#if or}
		<p class="flex items-center gap-4 text-sm text-muted">
			<span aria-hidden="true" class="h-px flex-1 bg-line"></span>
			or
			<span aria-hidden="true" class="h-px flex-1 bg-line"></span>
		</p>
	{/if}
</div>
