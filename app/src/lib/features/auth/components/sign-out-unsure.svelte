<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { CardContent, CardFooter } from '#lib/ui/card/index.js';
	import { session } from '../session.svelte.js';
	import SignOutButton from './sign-out-button.svelte';

	/**
	 * A sign out with no clear answer. This device already forgot the session, but the backend may
	 * still hold it, and then what comes next would be for the same player. Once the backend said that
	 * the player is still signed in, as after a reload, it says that instead.
	 */
	let {
		onsignedout,
		before = 'you go back to the app'
	}: {
		/** Runs once a later try worked. */
		onsignedout: () => unknown;
		/** What has to wait for a sign out that worked. It ends the sentence after "before". */
		before?: string;
	} = $props();

	let notice = $state<HTMLDivElement | null>(null);
	/** The page that shows this. The player can be on the way to another one when a try ends. */
	let here = '';

	// The button that was pressed is gone, or said nothing new: say it here.
	onMount(() => {
		here = page.url.href;
		notice?.focus();
	});

	async function tried(worked: boolean) {
		if (worked) return onsignedout();
		// The guard let pages through while the player was signed in. Going here again stops one that is
		// still opening, leaves one that has opened, and drops one that a hover loaded.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the address of a page of the app
		await goto(here, { replaceState: true, reset: false, invalidateAll: true });
		notice?.focus();
	}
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
		onsignedout={tried}
		class="min-h-11 w-full"
	/>
	{#if session.isSignedIn}
		<Button variant="link" href={resolve(ROUTES.home)} class="min-h-11">Stay signed in</Button>
	{/if}
</CardFooter>
