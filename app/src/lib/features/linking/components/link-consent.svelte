<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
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

	/**
	 * "Sign out" was pressed here, and the backend never confirmed it. The session remembers it too,
	 * for a player who leaves this page and comes back.
	 */
	let unsure = $state(false);
	let notice = $state<HTMLDivElement | null>(null);

	// Without the request: it belongs to the last account, so the next player has to start again.
	function signedOut(worked: boolean) {
		unsure = !worked;
		return goto(resolve(ROUTES.linkConsent), { replaceState: true });
	}

	async function signedOutAfterAll() {
		unsure = false;
		await tick();
		notice?.focus();
	}
</script>

<Card aria-labelledby="consent-title">
	<CardHeader>
		<CardTitle level="h1" id="consent-title">Link your account</CardTitle>
	</CardHeader>
	{#if (unsure || session.signOutUnconfirmed) && !request}
		<SignOutUnsure onsignedout={signedOutAfterAll} />
	{:else if session.isSignedIn && request}
		{#key `${session.email} ${request}`}
			<ConsentRequest handle={request} onsignedout={signedOut} />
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
