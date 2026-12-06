<script lang="ts">
	import { resolve } from '$app/paths';
	import NavIcon from './nav-icon.svelte';
	import PhoneMenu from './phone-menu.svelte';
	import { TAB_ITEMS, isCurrent } from './nav.js';

	let {
		pathname,
		organizer = false,
		ownCode = null
	}: { pathname: string; organizer?: boolean; ownCode?: string | null } = $props();
</script>

<!-- Mobile only: from 1024px the side nav takes over. Home, Players and Menu, for every player. The
     rest of the nav (Record a match, Events for an organizer member, Settings) is in the Menu sheet.
     The current tab is semibold and drops the letter spacing, like Menu. -->
<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 z-20 grid h-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] grid-cols-3 border-t border-line bg-primary/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
>
	{#each TAB_ITEMS as item (item.href)}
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
	<PhoneMenu {pathname} {organizer} />
</nav>
