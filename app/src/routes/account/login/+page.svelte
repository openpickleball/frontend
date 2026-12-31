<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		LoginForm,
		goAfterSignIn,
		inviteNext,
		keepNext,
		loadAccountState,
		loadPasskeyOffer,
		passkeyStepDue,
		session
	} from '#lib/features/auth/index.js';
	import { Late } from '#lib/ui/late/index.js';

	// The way to Create account. After a session ended here, or a sign out, `next` is the last player's
	// page, and whoever makes an account is someone else, so a profile or a club stays behind (frontend#896).
	const signupHref = $derived(
		browser
			? keepNext(resolve(ROUTES.signup), page.url.searchParams, {
					shared: !session.expired && !session.signedOutHere
				})
			: undefined
	);

	// Back to where the player was going, but only to a path on this site.
	function go() {
		void goAfterSignIn(page.url.searchParams);
	}

	// After a password sign-in, with a code or without, one passkey step comes before `next`. A
	// passkey sign-in and a sign-up never set the offer, so they go straight on.
	let step = $state(false);
	const offer = new Late(loadPasskeyOffer);
	async function signedIn() {
		// `loadAccountState` does not throw today, but a failed read must never leave a signed-in
		// player on Sign in: with no answer, there is no step.
		try {
			await loadAccountState();
		} catch {
			return go();
		}
		// The step is an offer. If its code can't load, the player goes on without it.
		if (passkeyStepDue() && (await offer.load())) step = true;
		else go();
	}
</script>

<svelte:head>
	<title>{step ? 'Sign in faster next time' : 'Sign in'} · OPEN Pickleball</title>
</svelte:head>

{#if step && offer.current}
	<offer.current onfinish={go} />
{:else}
	<LoginForm
		onsuccess={signedIn}
		{signupHref}
		next={browser ? page.url.searchParams.get('next') : null}
		invited={browser && inviteNext(page.url.searchParams.get('next')) !== null}
	/>
{/if}
