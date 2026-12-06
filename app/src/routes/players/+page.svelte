<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import { MIN_SEARCH_LENGTH, PlayersSearch } from '#lib/features/find-players/index.js';
	import {
		RankingsPage,
		rankingAddress,
		type AreaChoice,
		type RankingFormat
	} from '#lib/features/rankings/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// One page: the search box on top, then the rankings. Text of 3 or more characters replaces the
	// rankings with the search results, across all players (search does not filter by format or
	// area). Clearing the box brings the rankings back, on the format and area they were on.
	let query = $state(untrack(() => data.q));
	const searching = $derived(query.trim().length >= MIN_SEARCH_LENGTH);

	// The address is the state: `?q=` is the text, `?format=singles` and `?area=region|city` are the
	// ranking's picks, and an empty one is left out. Each change replaces the address with a real
	// navigation, so Back leaves the page rather than stepping through every letter, and a reload,
	// Back from a profile or a shared link open on the same page. While there is text the picks stay
	// in the address, so clearing the box returns to them. Focus stays on the control in use.
	let wanted: string | null = null;

	async function keep(text: string, format: RankingFormat, area: AreaChoice) {
		const picks = rankingAddress(format, area).slice(1);
		const typed = text.trim() === '' ? '' : `q=${encodeURIComponent(text)}`;
		const joined = [picks, typed].filter(Boolean).join('&');
		const address = joined ? `?${joined}` : '';
		// A change still on its way counts, so a quick second one is never skipped.
		if (address === (wanted ?? page.url.search)) return;
		wanted = address;
		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the query is added
			await goto(`${resolve(ROUTES.players)}${address}`, { replace: true, reset: false });
		} finally {
			if (wanted === address) wanted = null;
		}
	}

	$effect(() => {
		const text = query;
		untrack(() => void keep(text, data.format, data.area));
	});

	// An address the page did not write itself (Back, Forward, or the Players link in the nav)
	// puts its text in the box. A change the page is still making is its own and is left alone.
	$effect(() => {
		const text = data.q;
		untrack(() => {
			if (wanted === null && text !== query) query = text;
		});
	});
</script>

<svelte:head>
	<title>Players · OPEN Pickleball</title>
</svelte:head>

<div class="pt-4">
	<h1 class="page-title">Players</h1>
</div>

<div class="mt-4">
	<PlayersSearch heading={false} bind:query />
</div>

{#if !searching}
	<div class="mt-8">
		<RankingsPage
			heading={false}
			format={data.format}
			area={data.area}
			onpick={(format, area) => void keep(query, format, area)}
		/>
	</div>
{/if}
