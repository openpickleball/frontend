<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { AcceptInvite } from '#lib/features/organizer/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>Organizer invite · OPEN Pickleball</title>
	<!-- The invite's key is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<!-- One invite of one account at a time. With nobody signed in, it goes to Sign in. -->
{#key `${session.email} ${params.key}`}
	<AcceptInvite inviteKey={params.key} />
{/key}
