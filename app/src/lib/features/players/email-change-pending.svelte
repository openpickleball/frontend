<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { session } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { CHANGE_EMAIL_ID, type EmailChangeStore } from './email-change.svelte.js';

	/**
	 * A change of login email that waits for its link: the new address, and Resend and Cancel.
	 * It shows what just happened (the link sent again, the change cancelled) and why a call
	 * failed. The login stays the old address until the link is opened, so it says so.
	 */
	let { store }: { store: EmailChangeStore } = $props();

	let status = $state<HTMLElement | null>(null);

	/** Move focus to the status after the page has updated, so a screen reader reads it. */
	export async function focusStatus(): Promise<void> {
		await tick();
		status?.focus();
	}

	async function resend() {
		await store.resend();
	}

	async function cancel() {
		if (await store.cancel()) {
			// The pending block is gone: give focus back to the action that starts a change.
			await tick();
			document.getElementById(CHANGE_EMAIL_ID)?.focus();
		}
	}
</script>

{#if store.pending}
	<div class="mt-8 grid max-w-md gap-4" data-testid="email-change-pending">
		<div bind:this={status} tabindex="-1" class="outline-none">
			<Alert>
				<AlertTitle class="wrap-anywhere">Waiting for you to confirm {store.pending}</AlertTitle>
				<AlertDescription>
					We sent a link to that address. Open it to finish.
					{#if session.passwordless}
						Until then your account's address is still {session.email}.
					{:else}
						Until then you still sign in with {session.email}.
					{/if}
				</AlertDescription>
			</Alert>
		</div>
		<div class="flex flex-wrap gap-3">
			<Button
				type="button"
				variant="outline"
				size="sm"
				aria-disabled={store.busy !== null}
				onclick={resend}
			>
				{#if store.busy === 'resend'}<Spinner />{/if}
				{store.busy === 'resend' ? 'Sending…' : 'Send the link again'}
			</Button>
			<Button
				type="button"
				variant="outline"
				size="sm"
				aria-disabled={store.busy !== null}
				onclick={cancel}
			>
				{#if store.busy === 'cancel'}<Spinner />{/if}
				{store.busy === 'cancel' ? 'Cancelling…' : 'Cancel the change'}
			</Button>
		</div>
		{#if store.problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{store.problem}</AlertTitle>
			</Alert>
		{/if}
	</div>
{/if}
<!-- Always in the page, so a screen reader announces the text that arrives in it. -->
<p
	role="status"
	class={cn('max-w-md text-sm text-muted', store.notice && (store.pending ? 'mt-4' : 'mt-8'))}
>
	{store.notice}
</p>
