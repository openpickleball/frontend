<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { CommunityStats, SettingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>How community stats work · OPEN Pickleball</title>
</svelte:head>

<SettingsPage
	title="How community stats work"
	parents={[{ label: 'Profile visibility', href: resolve(ROUTES.profilePrivacy) }]}
>
	<CommunityStats />
</SettingsPage>
