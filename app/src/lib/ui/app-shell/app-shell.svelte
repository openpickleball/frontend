<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AccountInfo } from './nav.js';
	import SiteFooter from './site-footer.svelte';
	import SkipLink from './skip-link.svelte';
	import SideNav from './side-nav.svelte';
	import TabBar from './tab-bar.svelte';
	import TopBar from './top-bar.svelte';

	let {
		pathname,
		children,
		bare = false,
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
</script>

<SkipLink />

<!-- eslint-disable-next-line local/no-arbitrary-tailwind-values -- side nav column beside the page, no default template -->
<div class={['min-h-svh', !bare && 'lg:grid lg:grid-cols-[auto_1fr]']}>
	{#if !bare}<SideNav {pathname} {account} {needsYou} {unread} {organize} {ownCode} />{/if}
	<div>
		<TopBar always={bare} {pathname} {needsYou} {unread} />
		<!-- One column, 672px wide, with the site gutter. Room below for the tab bar on mobile. -->
		<main
			id="main"
			class={[
				'mx-auto outline-none w-full max-w-[calc(var(--container-2xl)+2*var(--spacing-gutter))] pt-2 pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))] lg:pt-12',
				'pb-16'
			]}
		>
			{@render children()}
		</main>
		<SiteFooter {bare} />
	</div>
	{#if !bare}<TabBar {pathname} {account} {organize} {ownCode} />{/if}
</div>
