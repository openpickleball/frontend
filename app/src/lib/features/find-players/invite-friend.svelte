<script lang="ts">
	import { tick } from 'svelte';
	import UserPlusIcon from '@lucide/svelte/icons/user-plus';
	import { myCode } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Invite } from './invite.svelte.js';

	const invite = new Invite(() => myCode.code);
	let alert = $state<HTMLElement | null>(null);
	let status = $state<HTMLElement | null>(null);

	// The messages are under the button, where the tab bar can cover them. Focus stays on the button.
	async function press() {
		await invite.press();
		await tick();
		(alert ?? status)?.scrollIntoView({ block: 'nearest' });
	}
</script>

<!-- The invite for a friend who isn't on OPEN yet (frontend#899). The page says why, above it. -->
<div class="@container grid gap-2">
	<Button
		variant="outline"
		size="sm"
		class="justify-self-start"
		aria-disabled={invite.sharing}
		onclick={press}
	>
		<UserPlusIcon aria-hidden="true" />{invite.label}
	</Button>
	{#if invite.problem}
		<p bind:this={alert} role="alert" class="max-w-md text-sm text-danger">{invite.problem}</p>
	{/if}
	{#if invite.byHand}
		<p
			class="max-w-md text-sm wrap-anywhere whitespace-pre-line text-secondary select-all"
			data-testid="invite-text"
		>
			{invite.byHand}
		</p>
	{/if}
	<!-- Here from the start, so a screen reader hears what is put in it. Out of the flow while
		empty, so it adds no gap. No role, because the page has a status of its own beside it. -->
	<p
		bind:this={status}
		aria-live="polite"
		aria-atomic="true"
		class="max-w-md text-sm text-secondary empty:absolute"
		data-testid="invite-status"
	>
		{#if invite.copied}Invite copied. Paste it in a message to them.{/if}
	</p>
</div>
