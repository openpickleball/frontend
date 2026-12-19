<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { CardContent, CardFooter } from '#lib/ui/card/index.js';
	import { session } from '../session.svelte.js';
	import { PUSH_OFF } from '../sign-out-flow.svelte.js';
	import SignOutButton from './sign-out-button.svelte';

	/**
	 * A sign out with no clear answer. This device already forgot the session, but the backend may
	 * still hold it, and then what comes next would be for the same player. Once the backend said that
	 * the player is still signed in, as after a reload, it says that instead.
	 */
	let {
		before = 'you go back to the app'
	}: {
		/** What has to wait for a sign out that worked. It ends the sentence after "before". */
		before?: string;
	} = $props();

	let notice = $state<HTMLDivElement | null>(null);
	// The button that was pressed is gone, or says nothing new: say it here, after each lost try too.
	$effect(() => {
		if (!session.signingOut) notice?.focus();
	});
</script>

<CardContent>
	<Alert bind:ref={notice} variant="destructive" tabindex={-1} class="outline-none">
		<CircleAlertIcon aria-hidden="true" />
		{#if session.isSignedIn}
			<AlertTitle>You're still signed in.</AlertTitle>
			<AlertDescription>Sign out before {before}.</AlertDescription>
		{:else}
			<AlertTitle>We couldn't confirm that you're signed out.</AlertTitle>
			<AlertDescription>Check your connection, then try again before {before}.</AlertDescription>
		{/if}
	</Alert>
</CardContent>
<CardFooter>
	<SignOutButton
		label={session.isSignedIn ? 'Sign out' : 'Try signing out again'}
		from={() => page.url}
		class="min-h-11 w-full"
	/>
	{#if session.isSignedIn}
		<Button variant="link" href={resolve(ROUTES.home)} class="min-h-11">Stay signed in</Button>
		{#if page.url.search.includes(PUSH_OFF)}
			<p class="text-center text-sm text-muted">
				Notifications are now off on this device. You can allow them again in Settings.
			</p>
		{/if}
	{/if}
</CardFooter>
