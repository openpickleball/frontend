<script lang="ts">
	import { browser } from '$app/env';
	import { session } from '#lib/features/auth/index.js';
	import { AcceptInvite } from '#lib/features/organizer/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>Organizer invite · OPEN Pickleball</title>
	<!-- The invite's key is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

{#if session.isSignedIn || !browser}
	<!-- One invite of one account at a time. -->
	{#key `${session.email} ${params.key}`}
		<AcceptInvite inviteKey={params.key} />
	{/key}
{:else}
	<!-- The session just ended. The guard is on its way to another page. -->
	<LoadingState label="Loading…" variant="page" />
{/if}
