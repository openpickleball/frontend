<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { BECOME_ORGANIZER, CreateOrganizer } from '#lib/features/organizer/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>{BECOME_ORGANIZER} · OPEN Pickleball</title>
</svelte:head>

<!-- Any signed-in player, member or not: the layout's guard sends everyone else to sign in. The
     backend decides who may create an organizer. -->
<SettingsPage title={BECOME_ORGANIZER} back="settings">
	{#if session.isSignedIn}
		<CreateOrganizer />
	{/if}
</SettingsPage>
