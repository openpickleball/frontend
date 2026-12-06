<script lang="ts">
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import NotificationsBell from './notifications-bell.svelte';
	import Wordmark from './wordmark.svelte';

	let {
		always = false,
		pathname = '',
		needsYou = 0,
		unread = false
	}: {
		always?: boolean;
		/** The current page, so the bell shows when it is Notifications. */
		pathname?: string;
		/** How many matches need the player: the bell shows the count. */
		needsYou?: number;
		/** A notification is unread: the bell shows a dot, when nothing needs the player. */
		unread?: boolean;
	} = $props();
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
			<NotificationsBell {pathname} {needsYou} {unread} />
		{/if}
		<ThemeToggle class="-mr-3" />
	</div>
</header>
