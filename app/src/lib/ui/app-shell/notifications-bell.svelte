<script lang="ts">
	import { resolve } from '$app/paths';
	import BellIcon from '@lucide/svelte/icons/bell';
	import { Button } from '#lib/ui/button/index.js';
	import { cn } from '#lib/ui/utils.js';
	import NavBadge from './nav-badge.svelte';
	import UnreadDot from './unread-dot.svelte';
	import { NOTIFICATIONS_HREF, bellName, isCurrent } from './nav.js';

	/**
	 * The bell: the way to Notifications, in the top bar below 1024px and alone at the right end of
	 * the side nav's logo row from 1024px. It shows the Needs you count, or a dot when only
	 * notifications are unread. Its name says the same, so the digits are for the eye only. On
	 * Notifications it is the one current item: a circle in the side nav's current-item colors and a
	 * heavier icon, with `aria-current="page"`. High contrast mode draws no fill or ring, and every
	 * button's transparent border, so there the current circle is a thick border.
	 */
	let {
		pathname,
		needsYou = 0,
		unread = false,
		class: className
	}: {
		/** The current page, so the bell looks current on Notifications. */
		pathname: string;
		/** How many matches need the player. */
		needsYou?: number;
		/** A notification is unread. */
		unread?: boolean;
		class?: string;
	} = $props();

	const current = $derived(isCurrent({ href: NOTIFICATIONS_HREF }, pathname));
</script>

<!-- 44px target, like the theme toggle. -->
<!-- eslint-disable local/no-arbitrary-tailwind-values -- system colors for high contrast mode (frontend#1051); Tailwind has no classes for them -->
<Button
	variant="ghost"
	size="icon"
	href={resolve(NOTIFICATIONS_HREF)}
	aria-label={bellName(needsYou, unread)}
	aria-current={current ? 'page' : undefined}
	class={cn(
		'relative size-11 rounded-full text-muted hover:text-secondary aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-sidebar-border aria-[current=page]:ring-inset forced-colors:aria-[current=page]:border-4 forced-colors:aria-[current=page]:border-[Highlight]',
		className
	)}
	data-testid="notifications-bell"
>
	<BellIcon class={current ? 'size-5 stroke-2' : 'size-5'} aria-hidden="true" />
	{#if needsYou > 0}
		<!-- Over the bell's top right, with a ring of the page color so it stands clear. -->
		<NavBadge count={needsYou} class="absolute top-1 left-5 ring-2 ring-primary" />
	{:else if unread}
		<UnreadDot class="absolute top-2.5 right-2.5 ring-2 ring-primary" />
	{/if}
</Button>
<!-- eslint-enable local/no-arbitrary-tailwind-values -->
