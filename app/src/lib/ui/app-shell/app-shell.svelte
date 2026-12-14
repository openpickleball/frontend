<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AccountInfo } from './nav.js';
	import SiteFooter from './site-footer.svelte';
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
		organizer = false,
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
		/** An organizer member: the navs add the Events entry. Display only. */
		organizer?: boolean;
		/** The player's own code, so their Insights page marks Home. Display only. */
		ownCode?: string | null;
	} = $props();

	let main = $state<HTMLElement | null>(null);

	/**
	 * The main area takes focus only for the skip link. With a lasting `tabindex`, a click on plain
	 * text, or on a button in Safari, would put focus on it. SvelteKit focuses the target after this,
	 * but on a second use only if the target can take focus.
	 */
	function focusMain(event: MouseEvent) {
		// Another tab or window opens: nothing moves here.
		if (!main || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		main.tabIndex = -1;
		main.addEventListener('blur', refuseFocus, { once: true });
		main.focus({ preventScroll: true });
	}

	function refuseFocus() {
		main?.removeAttribute('tabindex');
	}
</script>

<!--
	The skip link replaces this page's history entry. A second entry would stay behind when a link page
	(features/linking) or an organizer's invite replaces its own, with the link request or the invite's
	key still in its address.
-->
<a
	href="#main"
	data-sveltekit-replacestate
	onclickcapture={focusMain}
	class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-secondary focus:px-5 focus:py-2.5 focus:text-primary"
>
	Skip to content
</a>

<!-- eslint-disable-next-line local/no-arbitrary-tailwind-values -- side nav column beside the page, no default template -->
<div class={['min-h-svh', !bare && 'lg:grid lg:grid-cols-[auto_1fr]']}>
	{#if !bare}<SideNav {pathname} {account} {needsYou} {unread} {organizer} {ownCode} />{/if}
	<div>
		<TopBar always={bare} {pathname} {needsYou} {unread} />
		<!-- One column, 672px wide, with the site gutter. Room below for the tab bar on mobile. -->
		<main
			bind:this={main}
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
	{#if !bare}<TabBar {pathname} {account} {organizer} {ownCode} />{/if}
</div>
