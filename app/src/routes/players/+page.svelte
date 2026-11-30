<script lang="ts">
	import { PlayersSearch } from '#lib/features/find-players/index.js';
	import type { Snapshot } from './$types';

	let query = $state('');

	// Back from a player's profile puts the text back, and the page searches for it again.
	export const snapshot: Snapshot<string> = {
		capture: () => query,
		restore: (value) => {
			query = value;
		}
	};
</script>

<svelte:head>
	<title>Players · OPEN Pickleball</title>
</svelte:head>

<PlayersSearch bind:query />
