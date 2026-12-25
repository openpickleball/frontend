<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { session } from '#lib/features/auth/index.js';
	import { HistoryView, matchesAddress } from '#lib/features/matches/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { sendOn } from '../send-on.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The list lives under the player now (`/players/{code}/matches`). Old links, the installed
	// app's shortcuts and notifications still open /matches, which goes there and keeps `?show=`
	// and `?format=`. It replaces the history entry, so Back never lands here again.
	const waiting = $derived(myCode.status === 'idle' || myCode.status === 'loading');
	// The nav only peeks at your code, and says nothing of a failure or a missing player. So the page
	// asks for it, joining the nav's read. Not during a sign out, which clears it.
	$effect(() => {
		if (session.signOutPending || myCode.status !== 'idle') return;
		untrack(() => void myCode.load());
	});
	const goingTo = $derived(myCode.status === 'ready' && myCode.code ? myCode.code : null);
	sendOn(() => (goingTo === null ? null : matchesAddress(goingTo, page.url.search)));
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
