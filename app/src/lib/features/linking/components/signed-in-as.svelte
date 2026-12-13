<script lang="ts">
	import { SignOutButton, session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';

	/** Which account the link is for, and the way out for a player on the wrong one. */
	let {
		held,
		signingOut = $bindable(false),
		onsignedout
	}: {
		/** True while the page is busy with something a sign out must not cut across. */
		held: boolean;
		signingOut?: boolean;
		onsignedout: (worked: boolean) => unknown;
	} = $props();
</script>

<div class="grid gap-2">
	<p>
		Signed in as
		<strong class="font-semibold">{myCode.displayName ?? session.email}</strong>
		{#if myCode.code}<span class="whitespace-nowrap text-muted">{myCode.code}</span>{/if}
	</p>
	<div class="flex flex-wrap items-center gap-3">
		<span class="text-muted">Not you?</span>
		<SignOutButton bind:busy={signingOut} {held} {onsignedout} class="min-h-11" />
	</div>
</div>
