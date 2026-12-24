<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { toAppError, type AppError } from '#lib/api/index.js';
	import { ReauthCancelled, session, withReauth } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { requestDataExport } from './data-export.js';

	/**
	 * Profile > Copy of your data: ask for a copy. The backend needs a recent reauthentication,
	 * so the call goes through `withReauth`, then emails the login address a one-time link.
	 */
	let {
		deps = {},
		class: className
	}: {
		/** For tests. The page uses the real service. */
		deps?: Partial<{ requestDataExport: () => Promise<string> }>;
		class?: string;
	} = $props();

	/** A player with no password signs in with a connected account, not with the address. */
	const address = $derived(
		session.passwordless ? "your account's address" : 'the address you sign in with'
	);

	let busy = $state(false);
	let sent = $state(false);
	let problem = $state<string | null>(null);
	/**
	 * Count the results of each kind. The notice and the alert are keyed on them, so a repeat 202
	 * renders a new notice, and a retry that fails with the same message renders a new alert, which
	 * `role="alert"` announces again. The notice is a polite `role="status"` inserted with its text,
	 * which screen readers may not announce; only the new element is certain. They are counted
	 * apart, so an error does not render the earlier notice again. A cancel is not a result.
	 */
	let sends = $state(0);
	let errors = $state(0);
	/** The address the email goes to: the one signed in when the request was sent. */
	let sentTo = $state<string | null>(null);

	/**
	 * Text for a failed request. A 429 is the daily export limit or the account's general one, so
	 * "a moment" would not be true. A 404 means the account went while the request ran.
	 */
	const MESSAGES: Partial<Record<number, string>> = {
		429: "You've asked for a copy too many times. Try again later.",
		404: "We couldn't find your account. Sign in again and try again."
	};

	function messageFor(error: AppError): string {
		return (error.status !== null && MESSAGES[error.status]) || error.message;
	}

	async function ask() {
		if (busy) return;
		busy = true;
		// The earlier notice and error stay in place until this call settles: removing an alert and
		// putting it back would announce it again.
		const call = deps.requestDataExport ?? requestDataExport;
		const email = session.email;
		try {
			await withReauth(() => call());
			sentTo = email;
			sent = true;
			sends += 1;
			problem = null;
		} catch (cause) {
			// Cancelling the prompt changed nothing, so the page stays as it was before the press.
			if (!(cause instanceof ReauthCancelled)) {
				const error = toAppError(cause);
				problem = messageFor(error);
				errors += 1;
				// The account is gone, and its export with it: no email is coming. Any other error
				// leaves an earlier request sent, so its notice stays.
				if (error.status === 404) sent = false;
			}
		} finally {
			busy = false;
		}
	}
</script>

<div class={className}>
	<p class="max-w-md text-base text-muted">
		You can always get a copy of your data. We email a download link to {address}. The link works
		once and lasts 24 hours.
	</p>

	{#key sends}
		{#if sent}
			<Alert variant="success" class="mt-8 max-w-md">
				<CircleCheckIcon aria-hidden="true" />
				<AlertTitle>Request sent</AlertTitle>
				<AlertDescription>
					Check your email at {sentTo ?? address} for the download link. A new request replaces the earlier
					one.
				</AlertDescription>
			</Alert>
		{/if}
	{/key}

	{#key errors}
		{#if problem}
			<Alert variant="destructive" class="mt-8 max-w-md">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
	{/key}

	<Button class="mt-8" aria-disabled={busy} aria-busy={busy} onclick={ask}>
		{#if busy}<Spinner />{/if}
		Email me a download link
	</Button>
</div>
