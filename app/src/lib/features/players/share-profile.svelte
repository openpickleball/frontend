<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import ShareIcon from '@lucide/svelte/icons/share';
	import { Button } from '#lib/ui/button/index.js';
	import { Late } from '#lib/ui/late/index.js';

	/**
	 * "Share profile" on your own Home (frontend#898). The button is in the page from the start, so
	 * nothing moves. The dialog, with the QR code, loads after the page (frontend#863).
	 */
	let {
		code,
		load = () => import('./share-profile-dialog.svelte')
	}: {
		code: string;
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./share-profile-dialog.svelte')>;
	} = $props();

	const dialog = new Late(untrack(() => load));
	$effect(() => {
		untrack(() => void dialog.load());
	});

	let open = $state(false);
	let button = $state<HTMLElement | null>(null);

	async function show() {
		// The background load may be the try that fails, so a press gets one of its own.
		if ((await dialog.load()) || (await dialog.load())) {
			open = true;
			return;
		}
		toast.error("Share profile didn't load.", {
			id: 'share-profile-not-loaded',
			description: 'Check your connection, reload the page and try again.'
		});
	}
</script>

<Button
	bind:ref={button}
	variant="outline"
	size="sm"
	aria-haspopup="dialog"
	aria-expanded={open}
	onclick={show}
>
	<ShareIcon aria-hidden="true" />Share profile
</Button>
{#if dialog.current}
	<!-- The dialog has no opener of its own, and Safari doesn't focus a pressed button. -->
	<dialog.current
		{code}
		bind:open
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			button?.focus();
		}}
	/>
{/if}
