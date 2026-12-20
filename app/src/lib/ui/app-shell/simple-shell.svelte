<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house';
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { SimpleButton } from '#lib/ui/simple/index.js';
	import SiteFooter from './site-footer.svelte';
	import SkipLink from './skip-link.svelte';
	import Wordmark from './wordmark.svelte';

	let { pathname, children }: { pathname: string; children: Snippet } = $props();

	const home = resolve('/');
</script>

<SkipLink />

<!--
	The Simple layout (frontend#758): the OPEN mark at the top, one column, and no tab bar, side nav,
	bell or account menu. Every page but Home starts with "Back to Home". The footer keeps the source
	code link the license asks for.
-->
<div class="min-h-svh">
	<header
		class="flex h-(--header-height) items-center border-b-2 border-line pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))]"
	>
		<Wordmark />
	</header>
	<!-- The same column as the standard layout: 672px wide, with the site gutter. -->
	<main
		id="main"
		class="mx-auto w-full max-w-[calc(var(--container-2xl)+2*var(--spacing-gutter))] pt-8 pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pb-16 pl-[max(var(--spacing-gutter),env(safe-area-inset-left))] outline-none"
	>
		{#if pathname !== home}
			<SimpleButton href={home} icon={HouseIcon}>Back to Home</SimpleButton>
		{/if}
		{@render children()}
	</main>
	<SiteFooter bare />
</div>
