<script lang="ts">
	import { onDestroy } from 'svelte';
	import { MFA_REQUIRED, toAppError } from '#lib/api/index.js';
	import { ReauthCancelled } from '#lib/features/auth/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import { AccountChanged, withdrawVerification } from '../services.js';
	import {
		WITHDRAW,
		WITHDRAW_DIALOG_TITLE,
		WITHDRAW_FAILED,
		WITHDRAW_GONE,
		WITHDRAW_GONE_WHY,
		WITHDRAW_MEANS,
		WITHDRAW_NEW_REQUEST,
		WITHDRAW_NOT_ADMIN,
		WITHDRAW_QUESTION
	} from '../verification-copy.js';

	/**
	 * Asks before it withdraws the open request, and stays open until the backend answers. A 404
	 * says the request is not open any more: the dialog says so and closing it reads the request
	 * again (`onsettled`). Display only: the backend decides who may withdraw.
	 */
	let {
		open = $bindable(false),
		organizer,
		question,
		onwithdrawn,
		onsettled,
		onmfarequired,
		onclosed
	}: {
		open?: boolean;
		organizer: string;
		/** A moderator's question is open. */
		question: boolean;
		/** The request is withdrawn. The dialog is closing. */
		onwithdrawn: () => void;
		/** The request was not open: read it again. Called when the dialog has closed. */
		onsettled: () => void;
		/** The account has no two-factor. The dialog is closing. */
		onmfarequired: () => void;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');
	let gone = $state(false);
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	async function withdraw() {
		if (busy) return;
		if (gone) {
			open = false;
			return;
		}
		busy = true;
		problem = '';
		try {
			await withdrawVerification(organizer);
			if (destroyed) return;
			open = false;
			onwithdrawn();
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) {
				open = false;
				onmfarequired();
			} else if (error.status === 404) {
				gone = true;
				problem = `${WITHDRAW_GONE} ${WITHDRAW_GONE_WHY}`;
			} else if (error.status === 403) problem = WITHDRAW_NOT_ADMIN;
			else problem = WITHDRAW_FAILED;
		} finally {
			busy = false;
		}
	}

	function closed() {
		if (gone) {
			gone = false;
			onsettled();
		}
		onclosed();
	}
</script>

<ConfirmDialog
	bind:open
	bind:problem
	{busy}
	action={gone ? 'Close' : WITHDRAW}
	actionVariant={gone ? 'outline' : 'destructive-solid'}
	onconfirm={withdraw}
	onclosed={closed}
	class="max-h-svh overflow-y-auto wrap-anywhere"
>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>{WITHDRAW_DIALOG_TITLE}</AlertDialogTitle>
			<AlertDialogDescription class="grid gap-4">
				<span>{WITHDRAW_MEANS}</span>
				{#if question}<span>{WITHDRAW_QUESTION}</span>{/if}
				<span>{WITHDRAW_NEW_REQUEST}</span>
			</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
