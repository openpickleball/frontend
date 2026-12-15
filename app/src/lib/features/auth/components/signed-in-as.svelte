<script lang="ts">
	import type { Snippet } from 'svelte';
	import { myCode } from '#lib/features/players/index.js';
	import { session } from '../session.svelte.js';
	import SignOutButton from './sign-out-button.svelte';

	/** Which account the link is for, and the way out for a player on the wrong one. */
	let {
		held,
		signingOut = $bindable(false),
		onsignedout,
		detail = 'player',
		children
	}: {
		/** True while the page is busy with something a sign out must not cut across. */
		held: boolean;
		signingOut?: boolean;
		onsignedout: (worked: boolean) => unknown;
		/**
		 * What names the account: the player's name and OPEN Code (the name falls back to the
		 * address), or only the sign-in address, for a page that is about that address.
		 */
		detail?: 'player' | 'email';
		/** Shown between "Signed in as" and the way out. */
		children?: Snippet;
	} = $props();
</script>

<div class="grid gap-2">
	<p>
		Signed in as
		{#if detail === 'email'}
			<strong class="font-semibold">{session.email}</strong>
		{:else}
			<strong class="font-semibold">{myCode.displayName ?? session.email}</strong>
			{#if myCode.code}<span class="whitespace-nowrap text-muted">{myCode.code}</span>{/if}
		{/if}
	</p>
	{@render children?.()}
	<div class="flex flex-wrap items-center gap-3">
		<span class="text-muted">Not you?</span>
		<SignOutButton bind:busy={signingOut} {held} {onsignedout} class="min-h-11" />
	</div>
</div>
