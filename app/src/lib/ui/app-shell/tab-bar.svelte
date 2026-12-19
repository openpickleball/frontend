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
     The current tab is semibold and drops the letter spacing. -->
<nav
	aria-label="Main"
	class={[
		'fixed inset-x-0 bottom-0 z-20 grid h-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] border-t border-line bg-primary/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden',
		columns
	]}
>
	{#each items as item (item.href)}
		{@const current = isCurrent(item, pathname, ownCode)}
		<a
			href={resolve(item.href)}
			aria-current={current ? 'page' : undefined}
			class="flex flex-col items-center justify-center gap-1 text-xs tracking-wide text-muted hover:text-secondary focus-visible:-outline-offset-6 aria-[current=page]:font-semibold aria-[current=page]:tracking-normal aria-[current=page]:text-secondary"
		>
			<NavIcon name={item.icon} class={current ? 'size-5 stroke-2' : 'size-5'} />
			{item.label}
		</a>
	{/each}
	{#if account}<AccountTab {pathname} {account} />{/if}
</nav>
