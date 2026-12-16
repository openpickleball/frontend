<script lang="ts" module>
	import type { ListView } from '../list-page.svelte.js';
	export type Host = { view: ListView };
</script>

<script lang="ts">
	import { ListPage } from '../list-page.svelte.js';

	/** Mounts a `ListPage` for its tests, with the bits the pages bind. */
	let {
		read,
		host,
		onpage
	}: {
		read: () => Promise<string[]>;
		host: Host;
		onpage: (page: ListPage<string>) => void;
	} = $props();

	const page = new ListPage<string>({ read: () => read(), view: () => host.view });
	// svelte-ignore state_referenced_locally
	onpage(page);
</script>

<div bind:this={page.content} tabindex="-1" data-testid="content">
	{#if page.needsTwoFactor}<p>two-factor</p>{/if}
	{#if page.loadFailure}<p>failed {page.loadFailure.code}</p>{/if}
	<p data-testid="rows">{page.rows === null ? 'none' : page.rows.join(',')}</p>
</div>
