<script lang="ts">
	import { OwnCodeGate, ProfileDetails, SettingsPage } from '#lib/features/players/index.js';
	import { session } from '#lib/features/auth/index.js';
</script>

<svelte:head>
	<title>Profile details · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Profile details">
	{#if session.isSignedIn}
		<!-- The details belong to the player's code, so the gate finds it first. -->
		<OwnCodeGate
			fallbackClass="mt-8"
			loading="Loading your details…"
			signedOut="Sign in to see your profile details."
			errorText="We can't reach the server, so we can't load your details. Check your connection and try again."
		>
			<ProfileDetails />
		</OwnCodeGate>
	{/if}
</SettingsPage>
