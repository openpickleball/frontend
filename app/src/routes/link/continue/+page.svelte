<script lang="ts">
	import { ContinueLinking } from '#lib/features/linking/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Continue linking your account · OPEN Pickleball</title>
	<!-- The platform's request is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<ContinueLinking authorize={data.authorize} />
