<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		RankingsPage,
		rankingAddress,
		type AreaChoice,
		type RankingFormat
	} from '#lib/features/rankings/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The address is the pick. Each pick on the page replaces it with a real navigation, so
	// `page.url` and `data` follow, and Back from a profile, a reload or the nav link all open on
	// the format and area the address says. An area the player's place does not allow comes back
	// as everywhere, which takes it out of the address. Focus stays on the control the player used.
	let wanted: string | null = null;

	async function keep(format: RankingFormat, area: AreaChoice) {
		const query = rankingAddress(format, area);
		// A pick still on its way counts, so a quick second pick is never skipped.
		if (query === (wanted ?? page.url.search)) return;
		wanted = query;
		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the pick's query is added
			await goto(`${resolve(ROUTES.rankings)}${query}`, { replace: true, reset: false });
		} finally {
			if (wanted === query) wanted = null;
		}
	}
</script>

<svelte:head>
	<title>Rankings · OPEN Pickleball</title>
</svelte:head>

<RankingsPage format={data.format} area={data.area} onpick={keep} />
