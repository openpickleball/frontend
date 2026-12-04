<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import * as Sidebar from '#lib/ui/sidebar/index.js';
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import NavBadge from './nav-badge.svelte';
	import NavIcon from './nav-icon.svelte';
	import UnreadDot from './unread-dot.svelte';
	import Wordmark from './wordmark.svelte';
	import { isCurrent, needsYouName, notificationsName, sideNavItems, type NavItem } from './nav.js';

	let {
		pathname,
		account,
		needsYou = 0,
		unread = false,
		organizer = false
	}: {
		pathname: string;
		account?: Snippet;
		needsYou?: number;
		/** A notification is unread: Notifications shows a dot. */
		unread?: boolean;
		organizer?: boolean;
	} = $props();

	const items = $derived(sideNavItems(organizer));

	/** The link's name for screen readers, when it differs from the label. */
	function hiddenName(item: NavItem): string | null {
		if (item.href === '/notifications') return unread ? notificationsName(true) : null;
		return needsYouName(item, item.sideLabel, needsYou);
	}
</script>

<!-- From 1024px. Below that, the top bar and the tab bar take over. The banner landmark from 1024px. -->
<header class="sticky top-0 hidden h-svh lg:block">
	<Sidebar.Root class="border-r border-sidebar-border">
		<Sidebar.Header class="p-0 pt-8 pr-6 pl-8">
			<Wordmark />
		</Sidebar.Header>
		<!-- Content scrolls on a short window. Its padding leaves room for the pills and the focus ring. -->
		<Sidebar.Content class="pt-8 pr-6 pl-8">
			<nav aria-label="Main">
				<!-- Pulled left so the icons line up with the wordmark. -->
				<Sidebar.Menu class="-ml-3.5 w-auto gap-1">
					{#each items as item (item.href)}
						{@const current = isCurrent(item, pathname)}
						{@const name = hiddenName(item)}
						<Sidebar.MenuItem>
							<Sidebar.MenuButton isActive={current}>
								{#snippet child({ props })}
									<a
										{...props}
										href={resolve(item.href)}
										aria-current={current ? 'page' : undefined}
									>
										<NavIcon name={item.icon} />
										{#if name}
											<span aria-hidden="true">{item.sideLabel}</span>
											<span class="sr-only">{name}</span>
										{:else}
											{item.sideLabel}
										{/if}
										{#if item.href === '/' && needsYou > 0}
											<NavBadge count={needsYou} class="ml-auto" />
										{:else if item.href === '/notifications' && unread}
											<!-- In line with the middle of a count badge. -->
											<UnreadDot class="mr-1.5 ml-auto" />
										{/if}
									</a>
								{/snippet}
							</Sidebar.MenuButton>
						</Sidebar.MenuItem>
					{/each}
				</Sidebar.Menu>
			</nav>
		</Sidebar.Content>
		<Sidebar.Footer class="gap-4 p-0 pt-8 pr-6 pb-6 pl-8">
			<!-- Pulled left like the menu, so the icon lines up with the wordmark. -->
			<div class="flex"><FeedbackButton variant="ghost" icon class="-ml-1" /></div>
			{#if account}<div class="flex">{@render account()}</div>{/if}
			<div class="flex items-center justify-between text-sm text-faint">
				<span>Theme</span>
				<ThemeToggle class="-mr-3" />
			</div>
		</Sidebar.Footer>
	</Sidebar.Root>
</header>
