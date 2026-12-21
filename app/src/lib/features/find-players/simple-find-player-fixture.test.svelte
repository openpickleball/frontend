<script lang="ts">
	import type { PlayerCode } from '#lib/domain/index.js';
	import type { SearchFn, SearchOptions, SearchResult } from './search.js';
	import SimpleFindPlayer from './simple-find-player.svelte';

	let {
		query: start = '',
		search,
		lookup,
		searched
	}: {
		query?: string;
		search: SearchFn;
		lookup: (code: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;
		/** Each text the page put in the address. */
		searched: string[];
	} = $props();

	// The route's part: the address's text, which Search replaces.
	// svelte-ignore state_referenced_locally
	let query = $state(start);
</script>

<SimpleFindPlayer
	{query}
	{search}
	{lookup}
	onsearch={(text) => {
		searched.push(text);
		query = text;
	}}
/>
