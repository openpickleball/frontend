<script lang="ts">
	import { SettingsPage, YourData } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>Copy of your data · OPEN Pickleball</title>
</svelte:head>

<SettingsPage title="Copy of your data" back="settings">
	<YourData class="mt-8" />
</SettingsPage>
