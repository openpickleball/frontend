<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import { PlayersSearch } from '#lib/features/find-players/index.js';
	import {
		RankingsPage,
		playersAddress,
		rankingAddress,
		type AreaChoice,
		type PlayersView,
		type RankingFormat
	} from '#lib/features/rankings/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import type { PageProps, Snapshot } from './$types';

	let { data }: PageProps = $props();

	const uid = $props.id();
	const VIEWS = [
		{ value: 'search', label: 'Search' },
		{ value: 'rankings', label: 'Rankings' }
	];

	let query = $state('');

	// Back from a player's profile puts the text back, and the page searches for it again.
	export const snapshot: Snapshot<string> = {
		capture: () => query,
		restore: (value) => {
			query = value;
		}
	};

	// The view is a history entry, so Back returns to the other one. The ranking's picks replace
	// the entry instead. A view change is a real navigation: `page.url` and `data` follow it.
	async function show(view: PlayersView) {
		if (view === data.view) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the view's query is added
		await goto(`${resolve(ROUTES.players)}${playersAddress(view, new URLSearchParams())}`, {
			reset: false
		});
	}

	// The address is the pick. Each pick on the page replaces it with a real navigation, so
	// `page.url` and `data` follow, and Back from a profile, a reload or a link all open on the
	// format and area the address says. An area the player's place does not allow comes back as
	// everywhere, which takes it out of the address. Focus stays on the control the player used.
	let wanted: string | null = null;

	async function keep(format: RankingFormat, area: AreaChoice) {
		const address = playersAddress('rankings', new URLSearchParams(rankingAddress(format, area)));
		// A pick still on its way counts, so a quick second pick is never skipped.
		if (address === (wanted ?? page.url.search)) return;
		wanted = address;
		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved, then the pick's query is added
			await goto(`${resolve(ROUTES.players)}${address}`, { replace: true, reset: false });
		} finally {
			if (wanted === address) wanted = null;
		}
	}
</script>

<svelte:head>
	<title>Players · OPEN Pickleball</title>
</svelte:head>

<div class="pt-4">
	<h1 class="page-title">Players</h1>
</div>

<div class="mt-4">
	<Segmented
		name="{uid}-view"
		label="View"
		options={VIEWS}
		bind:value={() => data.view, (value) => void show(value as PlayersView)}
	/>
</div>

<div class="mt-8">
	{#if data.view === 'rankings'}
		<RankingsPage heading={false} format={data.format} area={data.area} onpick={keep} />
	{:else}
		<PlayersSearch heading={false} bind:query />
	{/if}
</div>
