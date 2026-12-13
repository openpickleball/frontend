<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { loadPage, session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import EndedNotice from './ended-notice.svelte';

	/**
	 * The stop on the way back to the platform's request for a player who is already signed in. The
	 * backend sent them to sign in because something else comes first: updated terms, which the
	 * notice above the page asks about, or two-factor. Only a press of Continue goes on, so the app
	 * and the backend can never send a player back and forth by themselves.
	 */
	let {
		authorize
	}: {
		/** The backend's authorize address (`authorizeNext`), or null when the link had none. */
		authorize: string | null;
	} = $props();

	let leaving = $state(false);

	// Any call tells whether the backend refuses this account. The layout answers a refusal.
	onMount(() => {
		if (myCode.status === 'idle') void myCode.load();
	});

	// An account with two-factor on only has to confirm it, which the layout's toast asks for.
	const needsTwoFactor = $derived(
		myCode.status === 'mfa-required' && session.mfaEnrolled === false
	);

	function goOn() {
		if (leaving || !authorize) return;
		leaving = true;
		loadPage(authorize);
	}
</script>

<Card aria-labelledby="continue-title">
	<CardHeader>
		<CardTitle level="h1" id="continue-title">Continue linking your account</CardTitle>
	</CardHeader>
	{#if !authorize}
		<CardContent><EndedNotice /></CardContent>
	{:else if needsTwoFactor}
		<CardContent>
			<Alert>
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>Your account needs two-factor authentication.</AlertTitle>
				<AlertDescription>
					Set it up first. Then go back to the app you came from and start again.
				</AlertDescription>
			</Alert>
		</CardContent>
		<CardFooter>
			<Button href={resolve(ROUTES.twoFactor)} class="w-full">Set up two-factor</Button>
		</CardFooter>
	{:else}
		<CardContent>
			<p class="text-muted">
				An app asked to link to your OPEN account. Nothing is shared until you allow it on the next
				page.
			</p>
		</CardContent>
		<CardFooter>
			<Button aria-disabled={leaving} aria-busy={leaving} onclick={goOn} class="w-full">
				{#if leaving}<Spinner />{/if}
				Continue
			</Button>
		</CardFooter>
	{/if}
</Card>
