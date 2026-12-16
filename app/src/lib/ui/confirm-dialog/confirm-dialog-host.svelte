<script lang="ts">
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import ConfirmDialog from './confirm-dialog.svelte';

	/** Test host: the caller's side of a ConfirmDialog, with a button that opens it. */
	let {
		open = $bindable(false),
		busy = false,
		problem = $bindable(''),
		onconfirm = () => {},
		onclosed
	}: {
		open?: boolean;
		busy?: boolean;
		problem?: string;
		onconfirm?: () => void;
		onclosed?: () => void | false;
	} = $props();
</script>

<button type="button" onclick={() => (open = true)}>Open it</button>
<ConfirmDialog bind:open bind:problem {busy} action="Do it" {onconfirm} {onclosed}>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>Made-up title</AlertDialogTitle>
			<AlertDialogDescription>Made-up text.</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
