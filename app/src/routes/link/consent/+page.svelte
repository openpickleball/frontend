<script lang="ts">
	import { LinkConsent } from '#lib/features/linking/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Link your account · OPEN Pickleball</title>
	<!-- The request's handle is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<LinkConsent request={data.request} />
