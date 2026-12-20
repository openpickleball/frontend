<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { ROUTES } from '#lib/domain/index.js';
	import { AGREEMENTS_REQUIRED_MESSAGE, type AppErrorKind } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';

	/**
	 * Why a list of matches did not load, in words that fit the cause. Only a lost connection asks
	 * the player to check it (a request that took too long counts as one). Too many requests asks
	 * the player to wait. A sign-in problem links to sign in, because trying again won't help.
	 *
	 * Try again is gone while the list loads again, so this puts focus on the `<section>` around it
	 * once the retry settles, or on the page title when the section went away with it. Give that
	 * section `tabindex={-1}`.
	 */
	let {
		kind,
		onretry,
		own = true,
		list
	}: {
		kind: AppErrorKind | null;
		/** Loads the list again. Resolves `false` when the answer was dropped, so focus stays. */
		onretry: () => Promise<boolean>;
		/** The signed-in player's own matches. False for another player's, on their profile. */
		own?: boolean;
		/** Names a list that isn't a player's matches, such as "Held matches". */
		list?: string;
	} = $props();

	const matches = $derived(list ?? (own ? 'Your matches' : 'These matches'));
	const lower = $derived(matches.charAt(0).toLowerCase() + matches.slice(1));

	async function retryAndKeepFocus(event: MouseEvent) {
		const section = (event.currentTarget as HTMLElement).closest('section');
		if (!(await onretry())) return;
		await tick();
		(section?.isConnected ? section : document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}
</script>

{#snippet retry()}
	<AlertAction>
		<Button variant="outline" size="sm" onclick={retryAndKeepFocus}>Try again</Button>
	</AlertAction>
{/snippet}

{#if kind === 'network'}
	<Alert>
		<WifiOffIcon aria-hidden="true" />
		<AlertTitle>You're offline.</AlertTitle>
		<AlertDescription>{matches} need a connection. Check it, then try again.</AlertDescription>
		{@render retry()}
	</Alert>
{:else if kind === 'throttled'}
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{matches} didn't load.</AlertTitle>
		<AlertDescription>
			Too many requests in a short time. Wait a minute, then try again.
		</AlertDescription>
		{@render retry()}
	</Alert>
{:else if failedOnHold(kind)}
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{matches} didn't load.</AlertTitle>
		<AlertDescription>{AGREEMENTS_REQUIRED_MESSAGE}</AlertDescription>
		{@render retry()}
	</Alert>
{:else if kind === 'unauthenticated'}
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>You're not signed in.</AlertTitle>
		<AlertDescription>
			<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button> to see {lower}.
		</AlertDescription>
	</Alert>
{:else}
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{matches} didn't load.</AlertTitle>
		<AlertDescription>
			Something went wrong on our side. Wait a moment, then try again.
		</AlertDescription>
		{@render retry()}
	</Alert>
{/if}
