<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { disputeCopy } from '../status.js';
	import ActionDialog from './action-dialog.svelte';

	let {
		open = $bindable(false),
		match,
		onconfirm,
		onclosed
	}: {
		open?: boolean;
		/** The match to dispute. Its status and what its players can do decide the words. */
		match: Match;
		/** Called when the player presses the dispute button, as the dialog closes. */
		onconfirm: () => void;
		/** Called once the dialog is gone and has handed focus back, however it closed. */
		onclosed?: () => void;
	} = $props();

	const copy = $derived(disputeCopy(match));
</script>

<!-- It asks for no reason, since the API takes none. -->
<ActionDialog
	bind:open
	title={copy.title}
	description={copy.description}
	action={copy.action}
	{onconfirm}
	{onclosed}
/>
