<script lang="ts">
	import { SignedInSessions, session } from '#lib/features/auth/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
</script>

<!--
	`+page@.svelte`: the new sign-in email links to /account/sessions, but this is a settings page
	with the nav, so it skips the account pages' centered column and uses the root layout only.
-->
<svelte:head>
	<title>Signed-in devices · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Signed-in devices" back="settings">
	{#if session.isSignedIn}
		<SignedInSessions />
	{/if}
</SettingsPage>
