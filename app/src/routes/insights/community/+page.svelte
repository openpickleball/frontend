<script lang="ts">
	import { CommunityPage } from '#lib/features/community/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Community · OPEN Pickleball</title>
</svelte:head>

<CommunityPage format={data.format} />
