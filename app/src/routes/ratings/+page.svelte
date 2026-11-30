<script lang="ts">
	import { WhatMovedIt } from '#lib/features/matches/index.js';
	import { RatingsPage } from '#lib/features/players/index.js';
</script>

<svelte:head>
	<title>Ratings · OPEN Pickleball</title>
</svelte:head>

<!-- "What moved it" links each match, so it comes from the matches feature, which already uses
     players: the page puts the two together. -->
<RatingsPage>
	{#snippet moved({ history, onpage })}
		<WhatMovedIt {history} {onpage} />
	{/snippet}
</RatingsPage>
