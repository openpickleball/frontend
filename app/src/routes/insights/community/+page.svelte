<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { CommunityPage } from '#lib/features/community/index.js';
	import { addressPick } from '../../players/[code]/insights/address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Singles or Doubles, kept in the address like the Insights pages (frontend#408).
	const pick = addressPick(
		() => resolve(ROUTES.community),
		() => data.format
	);
</script>

<svelte:head>
	<title>Community · OPEN Pickleball</title>
</svelte:head>

<CommunityPage {pick} />
