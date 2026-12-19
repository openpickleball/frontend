<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SignOutUnsure, leaveWhenSignedOut, session } from '#lib/features/auth/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';

	// Where a sign out the backend did not confirm ends (frontend#652), and where a reload of it asks
	// again. The guard sends a player here, and on to Sign in once nobody is signed in. It names no
	// account: the next player on this device may be the one who reads it.
	const over = $derived(
		session.status !== 'unknown' && !session.isSignedIn && !session.signOutUnconfirmed
	);

	// The back button reaches this page through the guard, and SvelteKit leaves the address of the page
	// before in the address bar then. A reload would open that page, so put this one's address there.
	afterNavigate(() => {
		const { pathname, search } = window.location;
		if (pathname === page.url.pathname && search === page.url.search) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address
		void goto(page.url.href, { replaceState: true, reset: false });
	});

	// Never rest here once the player is signed out, however the session ended.
	leaveWhenSignedOut(() => page.url);
</script>

<svelte:head>
	<title>Sign out · OPEN Pickleball</title>
	<!-- An invite's key can be in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<Card aria-labelledby="sign-out-title">
	<CardHeader>
		<CardTitle level="h1" id="sign-out-title">Sign out</CardTitle>
	</CardHeader>
	{#if over}
		<!-- On the way to Sign in. -->
		<CardContent><LoadingState label="Loading…" /></CardContent>
	{:else}
		<SignOutUnsure before="someone else uses this device" />
	{/if}
</Card>
