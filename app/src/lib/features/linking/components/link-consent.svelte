<script lang="ts">
	import { SignOutUnsure, session } from '#lib/features/auth/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import ConsentRequest from './consent-request.svelte';
	import EndedNotice from './ended-notice.svelte';

	/**
	 * The consent page. One request of one account at a time: another request or another account
	 * gets a new `ConsentRequest`, so nothing of the last one can show or act.
	 */
	let {
		request
	}: {
		/** The request's handle (`linkHandle`), or null when the address has none. */
		request: string | null;
	} = $props();

	let notice = $state<HTMLDivElement | null>(null);

	// After a sign out in this tab. A player who opens the app here signed out keeps their place.
	$effect(() => {
		if (session.signOutRevision > 0) notice?.focus();
	});
</script>

<Card aria-labelledby="consent-title">
	<CardHeader>
		<CardTitle level="h1" id="consent-title">Link your account</CardTitle>
	</CardHeader>
	{#if session.signOutUnconfirmed && !request}
		<SignOutUnsure />
	{:else if session.isSignedIn && request}
		{#key `${session.email} ${request}`}
			<ConsentRequest handle={request} />
		{/key}
	{:else if session.isSignedIn}
		<CardContent><EndedNotice /></CardContent>
	{:else if request}
		<!-- The session just ended. The guard is on its way to another page. -->
		<CardContent><LoadingState label="Loading…" /></CardContent>
	{:else}
		<CardContent><EndedNotice bind:ref={notice} title="You're signed out." /></CardContent>
	{/if}
</Card>
