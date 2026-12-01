<script lang="ts">
	import { untrack } from 'svelte';
	import { addressPick } from '../address-pick.svelte.js';
	import { WhatMovedIt } from '#lib/features/matches/index.js';
	import { RatingHistoryPage } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The same pick as the Ratings tab, carried in the address (frontend#408).
	const pick = addressPick(
		'/ratings/history',
		untrack(() => data.format)
	);
</script>

<svelte:head>
	<title>Rating history · OPEN Pickleball</title>
</svelte:head>

<!-- "What moved it" links each match, so it comes from the matches feature, which already uses
     players: the page puts the two together. -->
<RatingHistoryPage {pick}>
	{#snippet list({ history, onpage, empty })}
		<WhatMovedIt {history} {onpage} {empty} />
	{/snippet}
</RatingHistoryPage>
