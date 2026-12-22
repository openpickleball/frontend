<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError } from '../forms.js';
	import { watchSameAccount } from '../same-account.js';
	import { requestPasswordReset } from '../services.js';
	import { session } from '../session.svelte.js';

	/**
	 * A first password for an account with no password and no two-factor. It can't confirm that it's
	 * them, so the backend takes a first password only through the emailed reset link (backend ADR
	 * 0151). With two-factor, `ChangePasswordForm` sets it here.
	 */
	let busy = $state(false);
	let problem = $state('');
	let sentTo = $state<string | null>(null);
	/** Counted so a second link is announced again. */
	let links = $state(0);

	const { current, stillSameAccount } = watchSameAccount();

	async function send() {
		if (busy) return;
		busy = true;
		problem = '';
		try {
			if (!(await stillSameAccount()) || !current() || !session.email) return;
			const to = session.email;
			await requestPasswordReset(to);
			if (!current()) return;
			sentTo = to;
			links += 1;
		} catch (cause) {
			if (current()) problem = asAppError(cause).message;
		} finally {
			busy = false;
		}
	}
</script>

<Section title="Set a password">
	<div class="grid max-w-md gap-4 text-muted">
		<p>Your account has no password yet. We can email you a link to set one.</p>
		<p>
			Using the link signs you out on every device, this one too, and may disconnect your sign-in
			accounts. After that, sign in with your new password. If a sign-in account is no longer
			connected, you can connect it again here.
		</p>
	</div>
	<div class="mt-8 grid max-w-md gap-4">
		<div>
			<Button
				class="max-w-full whitespace-normal"
				onclick={send}
				aria-disabled={busy}
				aria-busy={busy}
			>
				{#if busy}<Spinner />{/if}
				{busy ? 'Sending…' : 'Email me a link'}
			</Button>
		</div>
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		{#key links}
			{#if sentTo && !problem}
				<Alert variant="success">
					<CircleCheckIcon aria-hidden="true" />
					<AlertTitle class="wrap-anywhere">We sent a link to {sentTo}.</AlertTitle>
					<AlertDescription>
						Nothing there after a few minutes? Check your spam folder.
					</AlertDescription>
				</Alert>
			{/if}
		{/key}
	</div>
</Section>
