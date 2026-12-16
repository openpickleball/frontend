<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { HistoryView, matchesAddress } from '#lib/features/matches/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The list lives under the player now (`/players/{code}/matches`). Old links, the installed
	// app's shortcuts and notifications still open /matches, which goes there and keeps `?show=`
	// and `?format=`. It replaces the history entry, so Back never lands here again.
	const waiting = $derived(myCode.status === 'idle' || myCode.status === 'loading');
	const goingTo = $derived(myCode.status === 'ready' && myCode.code ? myCode.code : null);
	$effect(() => {
		if (goingTo === null) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- matchesAddress() resolves it
		void goto(matchesAddress(goingTo, page.url.search), { replaceState: true });
	});
</script>

<svelte:head>
	{#if waiting || goingTo !== null}
		<title>Matches · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if waiting || goingTo !== null}
	<h1 class="page-title">Matches</h1>
	<LoadingState label="Opening your matches…" variant="page" />
{:else}
	<!-- No player yet, signed out or a failed load: the list's own gate says what to do. -->
	<div class="pt-4">
		<HistoryView page={data.page} states={data.states} format={data.format} />
	</div>
{/if}
