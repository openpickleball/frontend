<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { keepAuthorizeNext, session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { leave } from '../leave.js';
	import EndedNotice from './ended-notice.svelte';
	import SignOutUnsure from './sign-out-unsure.svelte';
	import SignedInAs from './signed-in-as.svelte';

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
	let signingOut = $state(false);
	/** "Sign out" was pressed here, and the backend never confirmed it. */
	let unsure = $state(false);
	let stopWaiting = () => {};

	// Any call tells whether the backend refuses this account. The layout answers a refusal.
	onMount(() => {
		if (myCode.status === 'idle') void myCode.load();
		return () => stopWaiting();
	});

	// An account with two-factor on only has to confirm it, which the layout's toast asks for.
	const needsTwoFactor = $derived(
		myCode.status === 'mfa-required' && session.mfaEnrolled === false
	);

	function goOn() {
		if (leaving || signingOut || !authorize) return;
		leaving = true;
		stopWaiting = leave(authorize, () => (leaving = false));
	}

	function signedOut(worked: boolean) {
		unsure = !worked;
		if (worked) return toSignIn();
	}

	// With the same address: it belongs to no account, so the next player can go on from here.
	function toSignIn() {
		const search = new URLSearchParams({ next: authorize ?? '' });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() builds the path, the query is added after
		return goto(keepAuthorizeNext(resolve(ROUTES.login), search), { replaceState: true });
	}
</script>

<Card aria-labelledby="continue-title">
	<CardHeader>
		<CardTitle level="h1" id="continue-title">Continue linking your account</CardTitle>
	</CardHeader>
	{#if !authorize}
		<CardContent><EndedNotice /></CardContent>
	{:else if unsure}
		<SignOutUnsure onsignedout={toSignIn} />
	{:else if !session.isSignedIn}
		<!-- On the way to sign in. -->
		<CardContent><LoadingState label="Loading…" /></CardContent>
	{:else if needsTwoFactor}
		<CardContent class="gap-8 wrap-anywhere">
			<Alert>
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>Your account needs two-factor authentication.</AlertTitle>
				<AlertDescription>
					Set it up first. Then go back to the app you came from and start again.
				</AlertDescription>
			</Alert>
			<SignedInAs held={leaving} bind:signingOut onsignedout={signedOut} />
		</CardContent>
		<CardFooter>
			<Button href={resolve(ROUTES.twoFactor)} class="w-full">Set up two-factor</Button>
		</CardFooter>
	{:else}
		<CardContent class="gap-8 wrap-anywhere">
			<p class="text-muted">
				An app asked to link to your OPEN account. If you allowed it before, you go straight back to
				it. If not, we ask you first.
			</p>
			<SignedInAs held={leaving} bind:signingOut onsignedout={signedOut} />
		</CardContent>
		<CardFooter>
			<Button
				aria-disabled={leaving || signingOut}
				aria-busy={leaving}
				onclick={goOn}
				class="w-full"
			>
				{#if leaving}<Spinner />{/if}
				Continue
			</Button>
		</CardFooter>
	{/if}
</Card>
