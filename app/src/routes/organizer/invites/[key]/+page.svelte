<script lang="ts">
	import { browser } from '$app/env';
	import { session } from '#lib/features/auth/index.js';
	import { AcceptInvite } from '#lib/features/organizer/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// A sign out keeps the page, which says so when the backend didn't confirm it.
	let last: string | null = null;
	const account = $derived.by(() => {
		if (session.email !== null) last = session.email;
		return last;
	});
</script>

<svelte:head>
	<title>Organizer invite · OPEN Pickleball</title>
	<!-- The invite's key is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

{#if account !== null || !browser}
	<!-- One invite of one account at a time. -->
	{#key `${account} ${params.key}`}
		<AcceptInvite inviteKey={params.key} />
	{/key}
{:else}
	<!-- Nobody is signed in. The guard is on its way to another page. -->
	<LoadingState label="Loading…" variant="page" />
{/if}
