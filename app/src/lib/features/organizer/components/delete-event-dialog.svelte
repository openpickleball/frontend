<script lang="ts">
	import { isAppError } from '#lib/api/index.js';
	import type { OrganizerEvent } from '#lib/domain/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import { DELETE_TEXT, deleteTitle, eventErrorCopy } from '../copy.js';
	import { deleteOrganizerEvent } from '../services.js';

	/**
	 * Confirms a delete, naming the Event. It stays open until the backend answers, so a refusal
	 * (matches or results files, or a 404) shows here.
	 */
	let {
		open = $bindable(false),
		event,
		ondeleted,
		ongone
	}: {
		open?: boolean;
		event: OrganizerEvent | null;
		ondeleted: (code: string) => void;
		/** The delete got 404: the Event or the authority to delete it is gone. */
		ongone: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');

	async function confirm() {
		if (!event || busy) return;
		// The Event this delete is for. The dialog may show another one by the time it answers.
		const code = event.code;
		const stillShowing = () => open && event?.code === code;
		busy = true;
		problem = '';
		try {
			await deleteOrganizerEvent(code);
			ondeleted(code);
			if (stillShowing()) open = false;
		} catch (error) {
			if (stillShowing()) problem = eventErrorCopy(error, 'delete').message ?? '';
			if (isAppError(error) && error.status === 404) ongone();
		} finally {
			busy = false;
		}
	}
</script>

<ConfirmDialog bind:open bind:problem {busy} action="Delete" onconfirm={confirm}>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>{deleteTitle(event?.name ?? '')}</AlertDialogTitle>
			<AlertDialogDescription>{DELETE_TEXT}</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
