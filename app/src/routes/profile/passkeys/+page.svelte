<script lang="ts">
	import { TwoFactorSettings, session } from '#lib/features/auth/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>Passkeys · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Passkeys">
	{#if session.isSignedIn}
		<TwoFactorSettings only="passkeys" />
	{/if}
</SettingsPage>
