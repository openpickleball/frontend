<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Late } from '#lib/ui/late/index.js';

	/**
	 * The feedback dialog with no opener, for the account menus: its code loads when the player picks
	 * "Send feedback" (frontend#863). When it can't load, a message says so.
	 */
	let {
		open = $bindable(false),
		onCloseAutoFocus,
		load = () => import('./feedback-button.svelte')
	}: {
		open?: boolean;
		/** Where focus goes when the dialog closes. Call `preventDefault()` to take it. */
		onCloseAutoFocus?: (event: Event) => void;
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./feedback-button.svelte')>;
	} = $props();

	const dialog = new Late(untrack(() => load));

	$effect(() => {
		if (open) untrack(() => void show());
	});

	async function show() {
		if (await dialog.load()) return;
		open = false;
		toast.error("The feedback form didn't load.", {
			id: 'feedback-not-loaded',
			description: 'Check your connection, reload the page and try again.'
		});
	}
</script>

{#if dialog.current}
	<dialog.current bind:open {onCloseAutoFocus}>
		{#snippet trigger()}{/snippet}
	</dialog.current>
{/if}
