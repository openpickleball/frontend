<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { withdrawCopy } from '../status.js';
	import ActionDialog from './action-dialog.svelte';

	let {
		open = $bindable(false),
		match,
		onconfirm,
		onclosed
	}: {
		open?: boolean;
		/** The match. A voided one has the dispute of its void to withdraw, which the words say. */
		match?: Match;
		/** Called when the player presses "Withdraw dispute", as the dialog closes. */
		onconfirm: () => void;
		/** Called once the dialog is gone and has handed focus back, however it closed. */
		onclosed?: () => void;
	} = $props();
</script>

<!-- A withdrawn dispute still counts as the player's one dispute, so the dialog says so first. -->
<ActionDialog
	bind:open
	title="Withdraw your dispute?"
	description={withdrawCopy(match)}
	action="Withdraw dispute"
	{onconfirm}
	{onclosed}
/>
