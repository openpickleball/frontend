<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES } from '#lib/domain/index.js';
	import { ProfileWelcome, keepNext, loginUrl, session } from '#lib/features/auth/index.js';
	import SignedInPage from './signed-in-page.svelte';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	// Both ways on come back here. Create account carries only a well-formed code.
	const loginHref = $derived(loginUrl(page.url.pathname + page.url.search));
	const signupHref = $derived(
		keepNext(resolve(ROUTES.signup), new URLSearchParams({ next: page.url.pathname }))
	);

	// The last account signed in while the page is open. A sign out leaves the page as it is, because
	// the app goes on to another one.
	let last: string | null = null;
	const account = $derived.by(() => {
		if (session.email !== null) last = session.email;
		return last;
	});
</script>

<!-- `welcome` comes from the load, never from the live session, as on a player's page. The club's page is
	not even made for a visitor: it reads the club, and it keeps its pick in the address. -->
{#if data?.welcome}
	<!-- As wide as the account pages. -->
	<div class="mx-auto w-full max-w-md pt-4 lg:pt-12">
		<ProfileWelcome page="club" {loginHref} {signupHref} />
	</div>
{:else}
	<!-- The page belongs to one club and one account, so another one gets a new page. -->
	{#key `${account} ${params.code}`}
		<SignedInPage code={params.code} format={data?.format ?? null} />
	{/key}
{/if}
