<script lang="ts">
	import type { Snippet } from 'svelte';
	import { session } from '../session.svelte.js';
	import SignOutButton from './sign-out-button.svelte';

	/** Which account the link is for, and the way out for a player on the wrong one. */
	let {
		held,
		from,
		player,
		children
	}: {
		/** True while the page is busy with something a sign out must not cut across. */
		held: boolean;
		/** This page, for its own sign out (`SignOutButton`). */
		from: () => Pick<URL, 'pathname' | 'search'>;
		/**
		 * The signed-in player (the linking pages pass `myCode`): their name and OPEN Code, with the
		 * address when there is no name yet. Leave it out to name only the sign-in address, for a page
		 * that is about that address. Passed in, because auth must not import the players feature.
		 */
		player?: { readonly displayName: string | null; readonly code: string | null };
		/** Shown between "Signed in as" and the way out. */
		children?: Snippet;
	} = $props();
</script>

<div class="grid gap-2">
	<p>
		Signed in as
		{#if player}
			<strong class="font-semibold">{player.displayName ?? session.email}</strong>
			{#if player.code}<span class="whitespace-nowrap text-muted">{player.code}</span>{/if}
		{:else}
			<strong class="font-semibold">{session.email}</strong>
		{/if}
	</p>
	{@render children?.()}
	<div class="flex flex-wrap items-center gap-3">
		<span class="text-muted">Not you?</span>
		<SignOutButton {held} {from} class="min-h-11" />
	</div>
</div>
