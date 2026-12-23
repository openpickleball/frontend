<script lang="ts">
	import HouseIcon from '@lucide/svelte/icons/house';
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { SimpleButton } from '#lib/ui/simple/index.js';
	import type { AccountInfo } from './nav.js';
	import SiteFooter from './site-footer.svelte';
	import SkipLink from './skip-link.svelte';
	import SideNav from './side-nav.svelte';
	import TabBar from './tab-bar.svelte';
	import TopBar from './top-bar.svelte';
	import Wordmark from './wordmark.svelte';

	let {
		pathname,
		children,
		bare = false,
		simple = false,
		account = null,
		needsYou = 0,
		unread = false,
		organize = false,
		ownCode = null
	}: {
		pathname: string;
		children: Snippet;
		/** No side nav or tab bar, for the sign-in and other account pages. */
		bare?: boolean;
		/**
		 * The Simple layout (frontend#758): the OPEN mark, one column, no tab bar, side nav, bell or
		 * account menu, and "Back to Home" on every page but Home. Only the chrome changes: the page
		 * stays in place, so turning Simple view on or off never mounts it again.
		 */
		simple?: boolean;
		/** The signed-in player: the account menu at the foot of the side nav, and the Account tab on a phone. */
		account?: AccountInfo | null;
		/** How many matches need the player. Above 0, the bell shows it as a badge. */
		needsYou?: number;
		/** A notification is unread: the bell shows a dot, when nothing needs the player. */
		unread?: boolean;
		/** The player has Organize: the navs add its entry. Display only. */
		organize?: boolean;
		/** The player's own code, so their Insights page marks Home. Display only. */
		ownCode?: string | null;
	} = $props();

	const home = resolve('/');
	/** The side nav and the tab bar: not on the bare pages, and not in Simple view. */
	const nav = $derived(!bare && !simple);
</script>

<SkipLink />

<!-- The data attributes say which bars cover the page, for the scroll padding in layout.css. -->
<!-- eslint-disable local/no-arbitrary-tailwind-values -- side nav column beside the page, no default template -->
<div
	class={['min-h-svh', nav && 'lg:grid lg:grid-cols-[auto_1fr]']}
	data-top-bar={simple ? undefined : bare ? 'always' : 'phone'}
	data-tab-bar={nav ? '' : undefined}
>
	<!-- eslint-enable local/no-arbitrary-tailwind-values -->
	{#if nav}<SideNav {pathname} {account} {needsYou} {unread} {organize} {ownCode} />{/if}
	<div>
		{#if simple}
			<!-- The Simple layout's header: the OPEN mark only, with a line under it. -->
			<header
				class="flex h-(--header-height) items-center border-b-2 border-line pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))]"
			>
				<Wordmark class="min-h-11" />
			</header>
		{:else}
			<TopBar always={bare} {pathname} {needsYou} {unread} />
		{/if}
		<!-- One column, 672px wide, with the site gutter. Room below for the tab bar on mobile. While
			anything in it is loading it is at least as high as the screen, so the footer waits below the
			first screen and doesn't jump when the content comes (frontend#866). -->
		<main
			id="main"
			class={[
				'mx-auto outline-none w-full max-w-[calc(var(--container-2xl)+2*var(--spacing-gutter))] pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))]',
				simple ? 'pt-8' : 'pt-2 lg:pt-12',
				'pb-16 has-data-[slot=loading-state]:min-h-svh'
			]}
		>
			{#if simple && pathname !== home}
				<SimpleButton href={home} icon={HouseIcon}>Back to Home</SimpleButton>
			{/if}
			{@render children()}
		</main>
		<SiteFooter bare={!nav} {simple} />
	</div>
	{#if nav}<TabBar {pathname} {account} {organize} {ownCode} />{/if}
</div>
