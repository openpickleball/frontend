<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		LoginForm,
		PasskeyOffer,
		goAfterSignIn,
		inviteNext,
		keepAuthorizeNext,
		loadAccountState,
		passkeyStepDue
	} from '#lib/features/auth/index.js';

	// Back to where the player was going, but only to a path on this site.
	function go() {
		void goAfterSignIn(page.url.searchParams);
	}

	// After a password sign-in, with a code or without, one passkey step comes before `next`. A
	// passkey sign-in and a sign-up never set the offer, so they go straight on.
	let step = $state(false);
	async function signedIn() {
		// `loadAccountState` does not throw today, but a failed read must never leave a signed-in
		// player on Sign in: with no answer, there is no step.
		try {
			await loadAccountState();
		} catch {
			return go();
		}
		if (passkeyStepDue()) step = true;
		else go();
	}
</script>

<svelte:head>
	<title>{step ? 'Sign in faster next time' : 'Sign in'} · OPEN Pickleball</title>
</svelte:head>

{#if step}
	<PasskeyOffer onfinish={go} />
{:else}
	<LoginForm
		onsuccess={signedIn}
		signupHref={browser
			? keepAuthorizeNext(resolve(ROUTES.signup), page.url.searchParams)
			: undefined}
		next={browser ? page.url.searchParams.get('next') : null}
		invited={browser && inviteNext(page.url.searchParams.get('next')) !== null}
	/>
{/if}
