<script lang="ts">
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { MATCHES_ARE_PERMANENT } from '../forms.js';
	import type { SharedPage } from '../guard.js';

	/**
	 * What a visitor with no account sees at a player's link (frontend#897) or a club's (frontend#993).
	 * It is the same for every code and never says whether a code belongs to anyone, so it takes no code
	 * and reads nothing.
	 */
	let {
		page,
		loginHref,
		signupHref
	}: {
		/** The kind of link the visitor opened. */
		page: SharedPage;
		/** Where Sign in goes. */
		loginHref: string;
		/** Where Create account goes. */
		signupHref: string;
	} = $props();
</script>

<svelte:head>
	<title>Welcome · OPEN Pickleball</title>
</svelte:head>

<Card aria-labelledby="welcome-title">
	<CardHeader>
		<CardTitle level="h1" id="welcome-title">Welcome to OPEN</CardTitle>
		<CardDescription>
			OPEN is a free, open-source pickleball rating system built by volunteers. No subscriptions, no
			ads.
		</CardDescription>
		<CardDescription>
			{page === 'club' ? 'Club pages' : 'Player profiles'} are only for signed-in players. Create an account
			or sign in to go on.
		</CardDescription>
		<CardDescription>
			Today every rating in the app is a pilot rating, and it can change as we refine the system.
			{MATCHES_ARE_PERMANENT}
		</CardDescription>
	</CardHeader>
	<CardFooter class="@container">
		<Button href={signupHref} class="w-full">Create account</Button>
		<Button variant="outline" href={loginHref} class="w-full">Sign in</Button>
	</CardFooter>
</Card>
