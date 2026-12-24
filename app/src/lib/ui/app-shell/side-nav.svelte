<script lang="ts">
	import { resolve } from '$app/paths';
	import * as Sidebar from '#lib/ui/sidebar/index.js';
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import AccountMenu from './account-menu.svelte';
	import NavIcon from './nav-icon.svelte';
	import NotificationsBell from './notifications-bell.svelte';
	import Wordmark from './wordmark.svelte';
	import { isCurrent, navItems, type AccountInfo } from './nav.js';

	let {
		pathname,
		account = null,
		needsYou = 0,
		unread = false,
		organize = false,
		ownCode = null
	}: {
		pathname: string;
		account?: AccountInfo | null;
		needsYou?: number;
		/** A notification is unread: the bell shows a dot, when nothing needs the player. */
		unread?: boolean;
		organize?: boolean;
		/** The player's own code, so their Insights page marks Home. */
		ownCode?: string | null;
	} = $props();

	const items = $derived(navItems(organize));
</script>

<!-- From 1024px. Below that, the top bar and the tab bar take over. The banner landmark from 1024px. -->
<header class="sticky top-0 hidden h-svh lg:block">
	<Sidebar.Root class="border-r border-sidebar-border">
		<!-- The bell is alone at the right end of the logo row. Its right edge, and the right edge
		     of the foot's icon buttons, are 12px (pr-3) from the column's edge. -->
		<Sidebar.Header class="p-0 pt-8 pr-3 pl-8">
			<div class="flex items-center justify-between">
				<Wordmark />
				<NotificationsBell {pathname} {needsYou} {unread} />
			</div>
		</Sidebar.Header>
		<!-- Content scrolls on a short window. Its padding leaves room for the pills and the focus ring. -->
		<Sidebar.Content class="pt-8 pr-6 pl-8">
			<nav aria-label="Main">
				<!-- Pulled left so the icons line up with the wordmark. -->
				<Sidebar.Menu class="-ml-3.5 w-auto gap-1">
					{#each items as item (item.href)}
						{const current = $derived(isCurrent(item, pathname, ownCode))}
						<Sidebar.MenuItem>
							<Sidebar.MenuButton isActive={current}>
								{#snippet child({ props })}
									<a
										{...props}
										href={resolve(item.href)}
										aria-current={current ? 'page' : undefined}
									>
										<NavIcon name={item.icon} />
										{item.sideLabel}
									</a>
								{/snippet}
							</Sidebar.MenuButton>
						</Sidebar.MenuItem>
					{/each}
				</Sidebar.Menu>
			</nav>
		</Sidebar.Content>
		<Sidebar.Footer class="p-0 pt-8 pr-3 pb-6 pl-8">
			<!-- The account button on the left, the theme toggle on the right, 12px (pr-3) from the
			     column's edge like the bell. -->
			<div class="flex items-center justify-between gap-2">
				{#if account}<AccountMenu {pathname} {account} />{/if}
				<ThemeToggle class={account ? '' : 'ml-auto'} />
			</div>
		</Sidebar.Footer>
	</Sidebar.Root>
</header>
