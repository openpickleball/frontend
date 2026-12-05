<script lang="ts">
	import { untrack } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		RankingsPage,
		rankingAddress,
		type RankingArea,
		type RankingFormat
	} from '#lib/features/rankings/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Each pick replaces the address, with no new history entry, so a reload and Back from a
	// player's profile open on it.
	function keep(format: RankingFormat, area: RankingArea) {
		const query = rankingAddress(format, area);
		// The browser's address, not `page.url`, which a shallow replaceState leaves as it was.
		if (location.search === query) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the pick's query is added
		replaceState(`${resolve(ROUTES.rankings)}${query}`, page.state);
	}

	const opening = untrack(() => ({ format: data.format, area: data.area }));
</script>

<svelte:head>
	<title>Rankings · OPEN Pickleball</title>
</svelte:head>

<RankingsPage format={opening.format} area={opening.area} onpick={keep} />
