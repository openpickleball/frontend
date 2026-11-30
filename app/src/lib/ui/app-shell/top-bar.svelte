<script lang="ts">
	import UserIcon from '@lucide/svelte/icons/user';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/ui/button/index.js';
	import { ThemeToggle } from '#lib/ui/theme-toggle/index.js';
	import { PROFILE_ITEM, isCurrent } from './nav.js';
	import Wordmark from './wordmark.svelte';

	let {
		always = false,
		pathname = '',
		profile = false
	}: {
		always?: boolean;
		/** The page's path, to mark the Profile link current. */
		pathname?: string;
		/** Show the Profile link: on every page with the navs, since the tab bar has no Profile tab. */
		profile?: boolean;
	} = $props();

	const current = $derived(isCurrent(PROFILE_ITEM, pathname));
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
		{#if profile}
			<!-- Sized like the theme toggle: a 44px target around the icon. The shell does not have the
			     player's name, so it shows the user icon, not initials. -->
			<Button
				variant="ghost"
				size="icon"
				href={resolve(PROFILE_ITEM.href)}
				aria-label={PROFILE_ITEM.label}
				aria-current={current ? 'page' : undefined}
				class="size-11 text-muted hover:text-secondary aria-[current=page]:text-secondary"
			>
				<UserIcon class={current ? 'size-5 stroke-2' : 'size-5'} aria-hidden="true" />
			</Button>
		{/if}
		<ThemeToggle class="-mr-3" />
	</div>
</header>
