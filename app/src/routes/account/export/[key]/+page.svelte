<script lang="ts">
	import { DataExportDownload } from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<!-- The key is in the URL: don't pass it on in a Referer header. -->
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<DataExportDownload key={params.key} />
