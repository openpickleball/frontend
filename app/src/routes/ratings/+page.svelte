<script lang="ts">
	import { untrack } from 'svelte';
	import { addressPick } from './address-pick.svelte.js';
	import { RatingsPage } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The pick opens on the format in the address and keeps it there (frontend#408).
	const pick = addressPick(
		'/ratings',
		untrack(() => data.format)
	);
</script>

<svelte:head>
	<title>Ratings · OPEN Pickleball</title>
</svelte:head>

<RatingsPage {pick} />
