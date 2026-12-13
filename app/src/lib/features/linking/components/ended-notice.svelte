<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';

	/** Nothing here can be answered any more, and only the platform can start again. */
	let {
		ref = $bindable(null),
		title = 'This request has ended.',
		text = 'Go back to the app you came from and start again.'
	}: {
		/** The notice itself, to move focus to it. */
		ref?: HTMLDivElement | null;
		title?: string;
		text?: string;
	} = $props();
</script>

<Alert bind:ref tabindex={-1} class="outline-none">
	<InfoIcon aria-hidden="true" />
	<AlertTitle>{title}</AlertTitle>
	<AlertDescription>{text}</AlertDescription>
</Alert>
