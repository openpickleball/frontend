<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A stand-in for PlayerProfile once its profile is ready: what the page leads with, then the title. */
	let { code, lead }: { code: string; lead?: Snippet } = $props();
</script>

<main id="main">
	{@render lead?.()}
	<h1 id="player-title" tabindex="-1">Profile for {code}</h1>
</main>
