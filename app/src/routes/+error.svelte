<script lang="ts">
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
	import { NotFound } from '#lib/ui/not-found/index.js';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/features/auth/index.js';

	const notFound = $derived(page.status === 404);
	// A members-only page the agreements hold kept from loading: the notice above says what to do.
	const held = $derived(page.status === 403 && page.error?.message === AGREEMENTS_REQUIRED_MESSAGE);
	// Nothing went wrong there: the page waits for the player to accept.
	const title = $derived(held ? 'Accept the updated terms' : 'Something went wrong');
</script>

<svelte:head>
	{#if !notFound}
		<title>{title} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#if notFound}
	<NotFound />
{:else}
	<Empty class="mt-4">
		<EmptyHeader>
			<EmptyMedia>
				<span class="mark size-10 text-line" aria-hidden="true"></span>
			</EmptyMedia>
			<EmptyTitle level="h1">{title}</EmptyTitle>
			<EmptyDescription>
				<p>
					{held
						? AGREEMENTS_REQUIRED_MESSAGE
						: "This page didn't load. Wait a moment and try again, or go back home."}
				</p>
			</EmptyDescription>
		</EmptyHeader>
		<EmptyContent>
			<Button href={resolve('/')}>Back to home</Button>
		</EmptyContent>
	</Empty>
{/if}
