<script lang="ts">
	import { resolve } from '$app/paths';
	import BellIcon from '@lucide/svelte/icons/bell';
	import { Button } from '#lib/ui/button/index.js';
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import UnreadDot from './unread-dot.svelte';
	import Wordmark from './wordmark.svelte';
	import { NOTIFICATIONS_ITEM, isCurrent, notificationsName } from './nav.js';

	let {
		always = false,
		pathname = '',
		unread = false
	}: {
		always?: boolean;
		/** The current page, so the bell shows when it is Notifications. */
		pathname?: string;
		/** A notification is unread: the bell shows a dot. */
		unread?: boolean;
	} = $props();

	const current = $derived(isCurrent(NOTIFICATIONS_ITEM, pathname));
</script>

<!-- Mobile only: from 1024px the side nav takes over, unless `always` (pages with no side nav). -->
<header
	class={[
		'sticky top-0 z-20 flex h-(--header-height) items-center justify-between gap-4 bg-primary/80 pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))] backdrop-blur-md',
		!always && 'lg:hidden'
	]}
>
	<Wordmark />
	<div class="flex items-center">
		<!-- The bell is the phone's way to Notifications. Pages with no nav have none. -->
		{#if !always}
			<!-- 44px target, like the theme toggle. -->
			<Button
				variant="ghost"
				size="icon"
				href={resolve(NOTIFICATIONS_ITEM.href)}
				aria-label={notificationsName(unread)}
				aria-current={current ? 'page' : undefined}
				class="relative size-11 text-muted hover:text-secondary aria-[current=page]:text-secondary"
				data-testid="notifications-bell"
			>
				<BellIcon class={current ? 'size-5 stroke-2' : 'size-5'} aria-hidden="true" />
				{#if unread}
					<!-- Over the bell's top right, with a ring of the page color so it stands clear. -->
					<UnreadDot class="absolute top-2.5 right-2.5 ring-2 ring-primary" />
				{/if}
			</Button>
		{/if}
		<ThemeToggle class="-mr-3" />
	</div>
</header>
