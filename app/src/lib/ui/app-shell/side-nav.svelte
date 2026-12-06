<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import { Button } from '#lib/ui/button/index.js';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import * as Sidebar from '#lib/ui/sidebar/index.js';
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import NavIcon from './nav-icon.svelte';
	import NotificationsBell from './notifications-bell.svelte';
	import Wordmark from './wordmark.svelte';
	import { isCurrent, navItems } from './nav.js';

	let {
		pathname,
		account,
		needsYou = 0,
		unread = false,
		organizer = false,
		ownCode = null
	}: {
		pathname: string;
		account?: Snippet;
		needsYou?: number;
		/** A notification is unread: the bell shows a dot, when nothing needs the player. */
		unread?: boolean;
		organizer?: boolean;
		/** The player's own code, so their Ratings and stats page marks Home. */
		ownCode?: string | null;
	} = $props();

	const items = $derived(navItems(organizer));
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
						{@const current = isCurrent(item, pathname, ownCode)}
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
			<!-- Sign out on the left. On the right, the feedback and theme buttons: one ghost icon
			     button style, the same size, icon size, color and hover. There is no Tooltip in the
			     design system, so the hint is the native `title`. -->
			<div class="flex items-center justify-between">
				{#if account}{@render account()}{/if}
				<div class="ml-auto flex items-center">
					<FeedbackButton>
						{#snippet trigger({ props })}
							<Button
								{...props}
								variant="ghost"
								size="icon"
								class="size-11 text-muted hover:text-secondary"
								aria-label="Send feedback"
								title="Send feedback"
								data-testid="feedback-icon"
							>
								<MessageSquareTextIcon class="size-5" aria-hidden="true" />
							</Button>
						{/snippet}
					</FeedbackButton>
					<ThemeToggle />
				</div>
			</div>
		</Sidebar.Footer>
	</Sidebar.Root>
</header>
