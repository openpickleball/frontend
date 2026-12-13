<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { ConnectedApps } from '#lib/features/linking/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>Connected apps · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Connected apps">
	{#if session.isSignedIn}
		<!-- The list belongs to one account, so another account gets a new one. -->
		{#key session.email}
			<ConnectedApps />
		{/key}
	{/if}
</SettingsPage>
