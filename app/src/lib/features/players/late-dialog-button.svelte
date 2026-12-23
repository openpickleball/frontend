<script lang="ts" generics="Props extends Record<string, unknown>">
	import { untrack, type Component } from 'svelte';
	import { toast } from 'svelte-sonner';
	import ShareIcon from '@lucide/svelte/icons/share';
	import { Button } from '#lib/ui/button/index.js';
	import { Late } from '#lib/ui/late/index.js';

	/**
	 * A share button on your own Home whose dialog loads after the page (frontend#863). The button
	 * is in the page from the start, so nothing moves.
	 */
	type Opened = { open?: boolean; onCloseAutoFocus?: (event: Event) => void };
	let {
		label,
		failed,
		id,
		props,
		load
	}: {
		label: string;
		/** The toast's title when the dialog did not load. */
		failed: string;
		/** The toast's id, so a second press shows no second toast. */
		id: string;
		/** What the dialog gets. */
		props: Props;
		load: () => Promise<{ default: Component<Props & Opened, object, 'open'> }>;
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
		toast.error(failed, {
			id,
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
	<ShareIcon aria-hidden="true" />{label}
</Button>
{#if dialog.current}
	<!-- The dialog has no opener of its own, and Safari doesn't focus a pressed button. -->
	<dialog.current
		{...props}
		bind:open
		onCloseAutoFocus={(event: Event) => {
			event.preventDefault();
			button?.focus();
		}}
	/>
{/if}
