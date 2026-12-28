<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { toAppError } from '#lib/api/index.js';
	import { watchSameAccount } from '#lib/features/auth/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import {
		ESTIMATE_REMOVED,
		REMOVE_ESTIMATE_TEXT,
		REMOVE_ESTIMATE_TITLE
	} from './estimate-copy.js';
	import type { ProfileStore } from './profile-store.svelte.js';

	/**
	 * The confirm before a player's own estimated rating goes. The backend takes it once and never
	 * again, so this first asks who is signed in: another tab shares the cookie, and the removal must
	 * not reach another account's estimate. Keep it mounted when the row goes, so focus can move on.
	 */
	let {
		store,
		open = $bindable(false),
		openerId
	}: {
		store: ProfileStore;
		open?: boolean;
		/** The Remove button's id. It gets focus back while it is there. */
		openerId: string;
	} = $props();

	let checking = $state(false);
	let problem = $state('');
	const busy = $derived(checking || store.estimateBusy);

	const { current, stillSameAccount } = watchSameAccount();

	async function remove() {
		if (busy) return;
		problem = '';
		checking = true;
		let same: boolean;
		try {
			same = await stillSameAccount();
		} catch (cause) {
			if (current()) problem = toAppError(cause).message;
			else open = false;
			return;
		} finally {
			checking = false;
		}
		if (!same || !current()) {
			open = false;
			return;
		}
		const removed = await store.removeEstimate();
		if (!removed && store.estimateError) {
			problem = store.estimateError;
			return;
		}
		open = false;
		if (removed) toast(ESTIMATE_REMOVED);
	}

	/** After a removal the button is gone with its row, so focus goes to the page title. */
	function afterAsk() {
		void tick().then(() =>
			(
				document.getElementById(openerId) ?? document.querySelector<HTMLElement>('h1[tabindex]')
			)?.focus()
		);
	}
</script>

<ConfirmDialog
	bind:open
	bind:problem
	{busy}
	action="Remove"
	actionVariant="destructive-solid"
	class="max-h-svh overflow-y-auto wrap-anywhere"
	onconfirm={remove}
	onclosed={afterAsk}
>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>{REMOVE_ESTIMATE_TITLE}</AlertDialogTitle>
			<AlertDialogDescription>{REMOVE_ESTIMATE_TEXT}</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
