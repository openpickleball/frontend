<script lang="ts">
	import XIcon from '@lucide/svelte/icons/x';
	import {
		Dialog,
		DialogClose,
		DialogContent,
		DialogDescription,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import ShareProfileLink from './share-profile-link.svelte';

	/** The dialog Share profile opens (frontend#898). `ShareProfile` loads it after the page. */
	let {
		code,
		open = $bindable(false),
		onCloseAutoFocus
	}: {
		code: string;
		open?: boolean;
		/** Where focus goes when the dialog closes. Call `preventDefault()` to take it. */
		onCloseAutoFocus?: (event: Event) => void;
	} = $props();
</script>

<Dialog bind:open>
	<!-- One column that can shrink, and scrolls, so large text fits a phone. -->
	<DialogContent
		{onCloseAutoFocus}
		class="max-h-svh grid-cols-1 overflow-y-auto"
		data-testid="share-profile-dialog"
	>
		<DialogHeader class="relative pr-12">
			<DialogTitle>Share your profile</DialogTitle>
			<DialogDescription>A friend can scan this QR code with their phone camera.</DialogDescription>
			<DialogClose
				aria-label="Close"
				class="absolute -top-2 right-0 inline-flex size-11 items-center justify-center rounded-full text-muted outline-none hover:text-secondary focus-visible:focus-ring"
			>
				<XIcon aria-hidden="true" class="size-5" />
			</DialogClose>
		</DialogHeader>
		<!-- Only here while the dialog is open, so each opening starts over. -->
		<ShareProfileLink {code} />
	</DialogContent>
</Dialog>
