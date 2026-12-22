<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '../button/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyMedia,
		EmptyTitle
	} from '../empty/index.js';

	let {
		headingId,
		homeLink = true
	}: {
		/** An id for the h1, which then takes focus from script (`tabindex="-1"`). */
		headingId?: string;
		/** The "Back to home" link. Off where the layout already shows one (Simple view). */
		homeLink?: boolean;
	} = $props();

	// The one not-found page: an unknown address (`+error.svelte`) and a page whose subject the
	// backend says is not there, such as an unknown or inactive player, show the same thing.
	const title = "We couldn't find this page";
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Empty class="mt-4">
	<EmptyHeader>
		<EmptyMedia>
			<span class="mark size-10 text-line" aria-hidden="true"></span>
		</EmptyMedia>
		<EmptyTitle
			level="h1"
			id={headingId}
			tabindex={headingId ? -1 : undefined}
			class={headingId ? 'outline-none' : undefined}
		>
			{title}
		</EmptyTitle>
		<EmptyDescription>
			<p>Check the address, or go back home.</p>
		</EmptyDescription>
	</EmptyHeader>
	{#if homeLink}
		<EmptyContent class="@container self-stretch">
			<Button href={resolve('/')}>Back to home</Button>
		</EmptyContent>
	{/if}
</Empty>
