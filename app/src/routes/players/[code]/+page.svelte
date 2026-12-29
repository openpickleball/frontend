<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import { ProfileWelcome, keepNext, loginUrl } from '#lib/features/auth/index.js';
	import PlayerPage from './player-page.svelte';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	// Both ways on come back here (frontend#896). Create account carries only a well-formed code.
	const loginHref = $derived(loginUrl(page.url.pathname + page.url.search));
	const signupHref = $derived(
		keepNext(resolve(ROUTES.signup), new URLSearchParams({ next: page.url.pathname }))
	);
</script>

<!-- `welcome` comes from the load, never from the live session, so a sign out or an expired session
	can't swap the page before the app leaves it. The player's page is not even made for a visitor, so
	nothing asks about the player. -->
{#if data?.welcome}
	<!-- As wide as the account pages. -->
	<div class="mx-auto w-full max-w-md pt-4 lg:pt-12">
		<ProfileWelcome page="player" {loginHref} {signupHref} />
	</div>
{:else}
	<PlayerPage {params} />
{/if}
