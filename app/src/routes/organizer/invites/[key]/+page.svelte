<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { AcceptInvite } from '#lib/features/organizer/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	// A sign out keeps the card until it has gone to its next page. A new one would go there too.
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

<!-- One invite of one account at a time. With nobody signed in, it goes away. -->
{#key `${account} ${params.key}`}
	<AcceptInvite inviteKey={params.key} />
{/key}
