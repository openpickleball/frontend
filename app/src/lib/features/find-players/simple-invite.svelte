<script lang="ts">
	import { tick } from 'svelte';
	import UserPlusIcon from '@lucide/svelte/icons/user-plus';
	import { myCode } from '#lib/features/players/index.js';
	import { SimpleButton, SimpleError } from '#lib/ui/simple/index.js';
	import { Invite } from './invite.svelte.js';

	const invite = new Invite(() => myCode.code);
	let alert = $state<HTMLElement | null>(null);
	let status = $state<HTMLElement | null>(null);

	// The messages are under the button, so bring them into view. Focus stays on the button.
	async function press() {
		await invite.press();
		await tick();
		(alert ?? status)?.scrollIntoView({ block: 'nearest' });
	}
</script>

<!-- `InviteFriend` in Simple view's large parts (frontend#899). -->
<div class="grid min-w-0 gap-4">
	<SimpleButton icon={UserPlusIcon} aria-disabled={invite.sharing} onclick={press}>
		{invite.label}
	</SimpleButton>
	{#if invite.problem}
		<div bind:this={alert}><SimpleError role="alert" text={invite.problem} /></div>
	{/if}
	{#if invite.byHand}
		<p class="max-w-md wrap-anywhere whitespace-pre-line select-all" data-testid="invite-text">
			{invite.byHand}
		</p>
	{/if}
	<!-- As in `InviteFriend`: here from the start, and out of the flow while empty. -->
	<p
		bind:this={status}
		aria-live="polite"
		aria-atomic="true"
		class="max-w-md font-semibold empty:absolute"
		data-testid="invite-status"
	>
		{#if invite.copied}Invite copied. Paste it in a message to them.{/if}
	</p>
</div>
