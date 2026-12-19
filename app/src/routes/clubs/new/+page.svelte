<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { CREATE_CLUB, CreateClub } from '#lib/features/clubs/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>{CREATE_CLUB} · OPEN Pickleball</title>
</svelte:head>

<!-- Any signed-in player: the layout's guard sends everyone else to sign in. The backend decides who
     may create a club. -->
<SettingsPage title={CREATE_CLUB}>
	{#if session.isSignedIn}
		<CreateClub />
	{/if}
</SettingsPage>
