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

	// The one not-found page: an unknown address (`+error.svelte`) and a page whose subject the
	// backend says is not there, such as an unknown or inactive player, show the same thing.
	const title = "We couldn't find this page";
</script>

<svelte:head>
	<title>{title} | OPEN Pickleball</title>
</svelte:head>

<Empty class="mt-4">
	<EmptyHeader>
		<EmptyMedia>
			<span class="mark size-10 text-line" aria-hidden="true"></span>
		</EmptyMedia>
		<EmptyTitle level="h1">{title}</EmptyTitle>
		<EmptyDescription>
			<p>Check the address, or go back home.</p>
		</EmptyDescription>
	</EmptyHeader>
	<EmptyContent>
		<Button href={resolve('/')}>Back to home</Button>
	</EmptyContent>
</Empty>
