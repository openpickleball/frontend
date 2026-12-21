<script lang="ts">
	import type { SearchFn } from './search.js';
	import SimpleFindPlayer from './simple-find-player.svelte';

	let { search }: { search: SearchFn } = $props();

	// The route's part, as the app does it: the address changes a moment after Search, once the
	// navigation is done, not at once.
	let query = $state('');
</script>

<SimpleFindPlayer
	{query}
	{search}
	lookup={async () => ({ ok: true, items: [] })}
	onsearch={(text) => setTimeout(() => (query = text), 50)}
/>
