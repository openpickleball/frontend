<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountTab from './account-tab.svelte';
	import NavIcon from './nav-icon.svelte';
	import { isCurrent, navItems, type AccountInfo } from './nav.js';

	let {
		pathname,
		account = null,
		organize = false,
		ownCode = null
	}: {
		pathname: string;
		account?: AccountInfo | null;
		organize?: boolean;
		ownCode?: string | null;
	} = $props();

	const items = $derived(navItems(organize));
	// One column per tab: the nav's pages, then Account. Written out so Tailwind sees each class.
	const columns = $derived(
		{ 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' }[items.length + (account ? 1 : 0)]
	);
</script>

<!-- Mobile only: from 1024px the side nav takes over. The nav's pages (Home, Record, Players, and
     Organize for an organizer member or a club admin), then the Account tab: the initials, opening a sheet with the
     account menu's items. Five tabs are 64px each at 320px, so a label fits on one line.
     The current tab is semibold and drops the letter spacing.
     The bar keeps its height with large text. Each tab is a size container, and once a label no
     longer fits under its icon (less than 2.5rem of height) or in its tab (less than 3.3rem of
     width: "Organize" takes 3.25rem) only the icon shows. The label stays in the tab for a screen
     reader (frontend#853). -->
<nav
	aria-label="Main"
	class={[
		'fixed inset-x-0 bottom-0 z-20 grid h-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] border-t border-line bg-primary/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden',
		columns
	]}
>
	{#each items as item (item.href)}
		{const current = $derived(isCurrent(item, pathname, ownCode))}
		<a
			href={resolve(item.href)}
			aria-current={current ? 'page' : undefined}
			class="@container-size flex flex-col items-center justify-center gap-1 text-xs tracking-wide text-muted hover:text-secondary focus-visible:-outline-offset-6 aria-[current=page]:font-semibold aria-[current=page]:tracking-normal aria-[current=page]:text-secondary"
		>
			<NavIcon name={item.icon} class={current ? 'size-5 stroke-2' : 'size-5'} />
			<span class="[@container_((width<3.3rem)_or_(height<2.5rem))]:sr-only">{item.label}</span>
		</a>
	{/each}
	{#if account}<AccountTab {pathname} {account} />{/if}
</nav>
