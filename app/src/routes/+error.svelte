<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyMedia,
		EmptyTitle
	} from '#lib/ui/empty/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		CLUBS_UNREAD,
		isBarePath
	} from '#lib/features/auth/index.js';
	import { simpleView } from '#lib/features/simple-view/index.js';

	const notFound = $derived(page.status === 404);
	// A members-only page the agreements hold kept from loading: the notice above says what to do.
	const held = $derived(page.status === 403 && page.error?.message === AGREEMENTS_REQUIRED_MESSAGE);
	// A club's admin page that can't tell whether the account is the club's admin.
	const clubsUnread = $derived(page.status === 503 && page.error?.message === CLUBS_UNREAD);
	// Nothing went wrong there: the page waits for the player to accept.
	const title = $derived(held ? 'Accept the updated terms' : 'Something went wrong');
	const text = $derived(
		held
			? AGREEMENTS_REQUIRED_MESSAGE
			: clubsUnread
				? CLUBS_UNREAD
				: "This page didn't load. Wait a moment and try again, or go back home."
	);

	// The Simple layout shows its own "Back to Home" on this page (as `+layout.svelte` and the
	// app shell decide it), so the page leaves its link out.
	const layoutHome = $derived(
		simpleView.active && !isBarePath(page.url.pathname) && page.url.pathname !== resolve('/')
	);

	let reading = $state(false);
	/** The page's load runs again, which reads the clubs once more. */
	async function again() {
		if (reading) return;
		reading = true;
		await invalidateAll();
		reading = false;
	}
</script>

<svelte:head>
	{#if !notFound}
		<title>{title} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if notFound}
	<NotFound homeLink={!layoutHome} />
{:else}
	<Empty class="mt-4">
		<EmptyHeader>
			<EmptyMedia>
				<span class="mark size-10 text-line" aria-hidden="true"></span>
			</EmptyMedia>
			<EmptyTitle level="h1">{title}</EmptyTitle>
			<EmptyDescription>
				<p>{text}</p>
			</EmptyDescription>
		</EmptyHeader>
		{#if clubsUnread || !layoutHome}
			<EmptyContent>
				{#if clubsUnread}
					<Button aria-disabled={reading} aria-busy={reading} onclick={() => void again()}>
						{#if reading}<Spinner />{/if}
						Try again
					</Button>
				{/if}
				{#if !layoutHome}
					<Button variant={clubsUnread ? 'outline' : 'default'} href={resolve('/')}>
						Back to home
					</Button>
				{/if}
			</EmptyContent>
		{/if}
	</Empty>
{/if}
