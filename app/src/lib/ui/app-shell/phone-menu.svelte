<script lang="ts">
	import { resolve } from '$app/paths';
	import MailIcon from '@lucide/svelte/icons/mail';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import { HELP_LINKS } from '#lib/ui/help.js';
	import * as Sheet from '#lib/ui/sheet/index.js';
	import * as Sidebar from '#lib/ui/sidebar/index.js';
	import NavIcon from './nav-icon.svelte';
	import { isCurrent, menuItems } from './nav.js';

	/**
	 * The last item of the tab bar below 1024px: a Menu button that opens a sheet from the bottom
	 * with the pages that have no tab (Rankings, Players, Events for an organizer member, Profile, Settings) and the help links.
	 * The Sheet traps focus, closes on Escape, its close button or the overlay, and gives focus back
	 * to Menu.
	 */
	let { pathname, organizer = false }: { pathname: string; organizer?: boolean } = $props();

	let open = $state(false);

	const items = $derived(menuItems(organizer));
	const help = $derived(HELP_LINKS.filter((link) => organizer || !link.organizersOnly));
	// The current page lives in the menu, so Menu looks current. Only to the eye: it is a button,
	// and the row inside the sheet carries aria-current.
	const current = $derived(items.some((item) => isCurrent(item, pathname)));
</script>

<Sheet.Root bind:open>
	<Sheet.Trigger>
		{#snippet child({ props })}
			<button
				{...props}
				data-current={current || undefined}
				data-testid="menu-button"
				class="flex flex-col items-center justify-center gap-1 text-xs tracking-wide text-muted hover:text-secondary focus-visible:-outline-offset-6 data-current:font-semibold data-current:tracking-normal data-current:text-secondary"
			>
				<MenuIcon class={current ? 'size-5 stroke-2' : 'size-5'} aria-hidden="true" />
				Menu
			</button>
		{/snippet}
	</Sheet.Trigger>
	<Sheet.Content side="bottom" class="max-h-svh overflow-y-auto">
		<!-- As tall as the close button (min-h-11 in ui/sheet), so the title lines up with it. -->
		<Sheet.Header>
			<Sheet.Title>Menu</Sheet.Title>
		</Sheet.Header>

		<!-- 4 from the title (the sheet's gap), then 8 between the groups. -->
		<div class="flex flex-col gap-8">
			<nav aria-label="More">
				<!-- Pulled left so the icons line up with the title, as in the side nav. -->
				<Sidebar.Menu class="-ml-3.5 w-auto gap-1">
					{#each items as item (item.href)}
						{@const here = isCurrent(item, pathname)}
						<Sidebar.MenuItem>
							<Sidebar.MenuButton isActive={here}>
								{#snippet child({ props })}
									<a
										{...props}
										href={resolve(item.href)}
										aria-current={here ? 'page' : undefined}
										onclick={() => (open = false)}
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

			<div class="flex flex-col gap-2">
				<h3 class="text-base font-semibold text-secondary">Help</h3>
				<Sidebar.Menu class="-ml-3.5 w-auto gap-1">
					<Sidebar.MenuItem>
						<FeedbackButton>
							{#snippet trigger({ props })}
								<Sidebar.MenuButton {...props}>
									<MessageSquareTextIcon aria-hidden="true" />
									Send feedback
								</Sidebar.MenuButton>
							{/snippet}
						</FeedbackButton>
					</Sidebar.MenuItem>
					{#each help as link (link.href)}
						<Sidebar.MenuItem>
							<Sidebar.MenuButton>
								{#snippet child({ props })}
									<!-- A mailto link opens the mail app, so no new tab, and the sheet stays open. -->
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an email address, resolve() is for app routes -->
									<a {...props} href={link.href}>
										<MailIcon aria-hidden="true" />
										{link.title}
									</a>
								{/snippet}
							</Sidebar.MenuButton>
						</Sidebar.MenuItem>
					{/each}
				</Sidebar.Menu>
			</div>
		</div>
	</Sheet.Content>
</Sheet.Root>
