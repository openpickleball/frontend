<script lang="ts">
	import MailIcon from '@lucide/svelte/icons/mail';
	import { onMount } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { INVITE_IN_EMAIL, PAGE_AFTER_EMAIL } from '../forms.js';
	import type { SharedPage } from '../guard.js';
	import { session } from '../session.svelte.js';

	let {
		loginHref,
		invited = false,
		toPage = null,
		provider = false
	}: {
		/** Where Go to sign in goes. */
		loginHref: string;
		/** The player is on the way to an organizer's or a club's invite. */
		invited?: boolean;
		/** The player is on the way to a player's profile or a club's page. */
		toPage?: SharedPage | null;
		/**
		 * The page a provider sends the player back to. Only leaves out Start over: the provider's
		 * account keeps the address it was given. The words are the same either way, because Create
		 * account shows this too and can't know how the player signed up.
		 */
		provider?: boolean;
	} = $props();

	let heading = $state<HTMLElement | null>(null);
	// Tell screen reader users the page changed.
	onMount(() => heading?.focus());
</script>

<Card aria-labelledby="check-title">
	<CardHeader>
		<MailIcon aria-hidden="true" class="size-10 text-muted" />
		<CardTitle level="h1" id="check-title" bind:ref={heading} tabindex={-1} class="outline-none">
			Check your email
		</CardTitle>
		<CardDescription>
			{#if session.email}
				We sent a link to <strong class="font-semibold wrap-anywhere text-secondary">
					{session.email}
				</strong>.
			{:else}
				We sent a link to your email address.
			{/if}
			Open it to verify your email, then sign in.
		</CardDescription>
	</CardHeader>
	<CardContent>
		<p class="text-sm text-faint">Nothing there after a few minutes? Check your spam folder.</p>
		<!--
			Not a resend button: this backend confirms by link, and its resend call always fails.
			Signing in again the same way, with the email and password or with the provider, sends a new
			link, at most once every 3 minutes, so that is what we point to.
		-->
		<p class="text-sm text-faint">
			Still no link, or it stopped working? Sign in the same way again, and we will send a new one,
			at most once every 3 minutes.
		</p>
		{#if invited}<p class="text-sm">{INVITE_IN_EMAIL}</p>{/if}
		{#if toPage}<p class="text-sm">{PAGE_AFTER_EMAIL[toPage]}</p>{/if}
	</CardContent>
	<CardFooter>
		<!-- The sign-in page keeps the pending notice above its form, so nothing is cleared here. -->
		<Button variant="outline" href={loginHref} class="w-full text-center whitespace-normal">
			Go to sign in
		</Button>
		{#if !provider}<p class="flex flex-wrap items-center gap-x-1 text-sm text-muted">
				Wrong address?
				<Button variant="link" class="min-h-10 px-0 text-sm" onclick={() => session.clearPending()}>
					Start over
				</Button>
			</p>{/if}
	</CardFooter>
</Card>
