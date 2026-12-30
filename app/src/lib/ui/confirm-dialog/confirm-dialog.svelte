<script lang="ts">
	import type { Snippet } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialog,
		AlertDialogAction,
		AlertDialogCancel,
		AlertDialogContent,
		AlertDialogFooter
	} from '#lib/ui/alert-dialog/index.js';
	import type { ButtonVariant } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';

	/**
	 * A confirm dialog that stays open while its action is out, so the answer belongs to it. The
	 * caller owns the action and sets `busy` and `problem` around it. The dialog holds Escape, a click
	 * outside and Cancel while busy, clears `problem` each time it opens, and, with `onclosed`, hands
	 * focus back to the caller instead of the browser.
	 */
	let {
		open = $bindable(false),
		busy = false,
		held = false,
		problem = $bindable(''),
		action,
		actionVariant,
		onconfirm,
		onclosed,
		class: className,
		header
	}: {
		open?: boolean;
		/** The action is out: no way out, and the action button shows a spinner. */
		busy?: boolean;
		/** The action waits, such as while a question that changed is read. The way out stays open. */
		held?: boolean;
		/** What went wrong, shown under the text. Cleared each time the dialog opens. */
		problem?: string;
		/** The action button's text. */
		action: string;
		actionVariant?: ButtonVariant;
		onconfirm: () => void;
		/**
		 * The dialog closed: put focus back. Without it the browser decides. Return `false` to let
		 * the browser return focus after all, for a close where the trigger is still there.
		 */
		onclosed?: () => void | false;
		class?: string;
		/** The `AlertDialogHeader` with the title and the text. */
		header: Snippet;
	} = $props();

	// Each time it opens: no earlier failure.
	$effect.pre(() => {
		if (open) problem = '';
	});

	/** No way out while the action is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (busy) blocked.preventDefault();
	}

	function afterClose(event: Event) {
		if (onclosed?.() === false) return;
		event.preventDefault();
	}
</script>

<AlertDialog bind:open={() => open, setOpen}>
	<AlertDialogContent
		class={className}
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={onclosed ? afterClose : undefined}
	>
		{@render header()}
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		<AlertDialogFooter>
			<AlertDialogCancel aria-disabled={busy}>Cancel</AlertDialogCancel>
			<AlertDialogAction
				variant={actionVariant}
				aria-disabled={busy || held}
				aria-busy={busy}
				onclick={onconfirm}
			>
				{#if busy}<Spinner />{/if}
				{action}
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
