<script lang="ts">
	import { onDestroy } from 'svelte';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ReauthCancelled } from '#lib/features/auth/index.js';
	import { AccountChanged } from '#lib/features/organizer/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import type { ConfirmText } from '../copy.js';

	/**
	 * Asks before an admin is removed, yourself included, or an organizer is stopped. It stays open
	 * until the backend answers. A 404 can mean that it is gone already or that the account may not
	 * remove it, so `isGone` reads what is true now and decides. Display only: the backend decides who
	 * may remove what.
	 */
	let {
		open = $bindable(false),
		text,
		action,
		notAllowed,
		remove,
		isGone,
		explain,
		ongone,
		onmfarequired,
		onclosed
	}: {
		open?: boolean;
		/** It stays set while the dialog closes. Null before the first one. */
		text: ConfirmText | null;
		/** The button that does it. */
		action: string;
		/** Why it is still there after a 404. */
		notAllowed: string;
		remove: () => Promise<void>;
		/** Is it gone, after a 404? */
		isGone: () => Promise<boolean>;
		/** Words any other refusal. */
		explain: (error: AppError) => string;
		/** It is gone: removed now, or before this. The dialog is closing. */
		ongone: () => void;
		/** The account has no two-factor. The dialog is closing. */
		onmfarequired: () => void;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	async function removed(): Promise<boolean> {
		try {
			await remove();
			return true;
		} catch (cause) {
			if (destroyed || toAppError(cause).kind !== 'not_found') throw cause;
		}
		return isGone();
	}

	async function confirm() {
		if (busy) return;
		busy = true;
		problem = '';
		try {
			const gone = await removed();
			if (destroyed) return;
			if (!gone) {
				problem = notAllowed;
				return;
			}
			open = false;
			ongone();
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) {
				open = false;
				onmfarequired();
				return;
			}
			problem = explain(error);
		} finally {
			busy = false;
		}
	}
</script>

<ConfirmDialog
	bind:open
	bind:problem
	{busy}
	{action}
	onconfirm={confirm}
	{onclosed}
	class="max-h-svh overflow-y-auto wrap-anywhere"
>
	{#snippet header()}
		{#if text}
			<AlertDialogHeader>
				<AlertDialogTitle>{text.title}</AlertDialogTitle>
				<AlertDialogDescription class="grid gap-2">
					{#each text.means as line (line)}
						<span>{`${line} `}</span>
					{/each}
				</AlertDialogDescription>
			</AlertDialogHeader>
		{/if}
	{/snippet}
</ConfirmDialog>
