<script lang="ts">
	import { onMount } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { SignOutButton } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { CardContent, CardFooter } from '#lib/ui/card/index.js';

	/**
	 * A sign out with no clear answer. This device already forgot the session, but the backend may
	 * still hold it, and then what comes next would be for the same player.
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

	// The button that was pressed is gone, or said nothing new: say it here.
	onMount(() => notice?.focus());

	function tried(worked: boolean) {
		if (worked) return onsignedout();
		notice?.focus();
	}
</script>

<CardContent>
	<Alert bind:ref={notice} variant="destructive" tabindex={-1} class="outline-none">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>We couldn't confirm that you're signed out.</AlertTitle>
		<AlertDescription>Check your connection, then try again before {before}.</AlertDescription>
	</Alert>
</CardContent>
<CardFooter>
	<SignOutButton label="Try signing out again" onsignedout={tried} class="min-h-11 w-full" />
</CardFooter>
