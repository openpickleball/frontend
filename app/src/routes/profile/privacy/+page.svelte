<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { OwnCodeGate, SettingsPage, VisibilitySettings } from '#lib/features/players/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
</script>

<svelte:head>
	<title>Profile visibility · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Profile visibility">
	{#if session.isSignedIn}
		<!-- The settings belong to the player's code, so the gate finds it first. -->
		<OwnCodeGate
			fallbackClass="mt-8"
			loading="Loading your settings…"
			signedOut="Sign in to change who can see your profile."
			errorText="We can't reach the server, so we can't load your settings. Check your connection and try again."
		>
			{#snippet children(mine)}
				<!-- The way to the public profile moved here from Home and the account menu. -->
				<div class="mt-4">
					<SectionLink href={resolve(ROUTES.player, { code: mine })}>
						See how others see your profile
					</SectionLink>
				</div>
				<VisibilitySettings class="mt-8" focusId={page.url.hash.slice(1)} />
			{/snippet}
		</OwnCodeGate>
	{/if}
</SettingsPage>
