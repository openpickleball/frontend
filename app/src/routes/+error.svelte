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

	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	{#if !notFound}
		<title>Something went wrong | OPEN Pickleball</title>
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
			<EmptyTitle level="h1">Something went wrong</EmptyTitle>
			<EmptyDescription>
				<p>This page didn't load. Wait a moment and try again, or go back home.</p>
			</EmptyDescription>
		</EmptyHeader>
		<EmptyContent>
			<Button href={resolve('/')}>Back to home</Button>
		</EmptyContent>
	</Empty>
{/if}
