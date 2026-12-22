<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { canConfirm, readCanConfirm } from '../reauth.svelte.js';
	import ChangePasswordForm from './change-password-form.svelte';
	import SetPassword from './set-password.svelte';

	/**
	 * The password section of Password and security. An account with no password sets its first one
	 * here when it can confirm that it's them, and from an emailed link when it can't. While that is
	 * not known neither shows, because the link would cost an account with two-factor its passkeys and
	 * sign-in accounts. An account with a password never waits.
	 */
	let failed = $state(false);
	const confirms = $derived(canConfirm());

	async function read() {
		failed = false;
		failed = (await readCanConfirm()) === null;
	}

	$effect(() => {
		if (confirms === null) untrack(() => void read());
	});
</script>

{#if confirms === null}
	<Section title="Password">
		{#if failed}
			<div class="grid max-w-md justify-items-start gap-4">
				<p class="text-muted">
					We can't check your two-factor settings right now. Check your connection and try again.
				</p>
				<Button variant="outline" size="sm" onclick={read}>Try again</Button>
			</div>
		{:else}
			<LoadingState label="Checking your two-factor settings…" />
		{/if}
	</Section>
{:else if confirms}
	<ChangePasswordForm />
{:else}
	<SetPassword />
{/if}
