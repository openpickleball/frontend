<script lang="ts">
	import UserIcon from '@lucide/svelte/icons/user';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import ALargeSmallIcon from '@lucide/svelte/icons/a-large-small';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import { resolve } from '$app/paths';
	import { Avatar, AvatarFallback, AvatarImage } from '#lib/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/ui/dropdown-menu/index.js';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import {
		SETTINGS_ITEM,
		accountCurrent,
		focusAccountTrigger,
		isCurrent,
		type AccountInfo
	} from './nav.js';

	/**
	 * The foot of the side nav: the player's initials and name, opening a menu upwards with Settings,
	 * Simple view (where it is offered), Send feedback and Sign out. The button looks current on
	 * Settings pages, and the Settings row inside the menu marks the page. Feedback and the sign out
	 * warning are dialogs that live outside the menu, which unmounts when it closes.
	 */
	let { pathname, account }: { pathname: string; account: AccountInfo } = $props();

	let feedbackOpen = $state(false);
	// The button shows the first name. The rest of the full name is read out, not repeated.
	const shown = $derived(account.firstName || account.name);
	const rest = $derived(
		account.firstName
			? account.name.startsWith(account.firstName)
				? account.name.slice(account.firstName.length)
				: `, ${account.name}`
			: ''
	);
	const inSettings = $derived(isCurrent(SETTINGS_ITEM, pathname));
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		data-current={accountCurrent(pathname) || undefined}
		data-testid="account-button"
		data-account-trigger=""
		class="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-full p-2 text-left text-base text-secondary hover:bg-sidebar-accent data-current:bg-sidebar-accent data-current:font-semibold data-current:ring-1 data-current:ring-sidebar-border data-[state=open]:bg-sidebar-accent"
	>
		<!-- A new Avatar per picture: bits-ui would keep an old "loaded" and hide the initials. -->
		{#key account.picture}
			<Avatar aria-hidden="true">
				{#if account.picture}
					<AvatarImage src={account.picture} alt="" />
				{/if}
				<AvatarFallback>
					{#if account.initials}{account.initials}{:else}<UserIcon
							class="size-4"
							aria-hidden="true"
						/>{/if}
				</AvatarFallback>
			</Avatar>
		{/key}
		<span class="min-w-0 flex-1 truncate">
			{shown}<span class="sr-only">{rest}, account menu</span>
		</span>
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start">
		<DropdownMenu.Item data-current={inSettings || undefined}>
			{#snippet child({ props })}
				<a
					{...props}
					href={resolve(SETTINGS_ITEM.href)}
					aria-current={inSettings ? 'page' : undefined}
				>
					<SettingsIcon aria-hidden="true" />
					Settings
				</a>
			{/snippet}
		</DropdownMenu.Item>
		{#if account.simpleView}
			<DropdownMenu.Item onSelect={account.simpleView}>
				<ALargeSmallIcon aria-hidden="true" />
				Simple view
			</DropdownMenu.Item>
		{/if}
		<DropdownMenu.Item onSelect={() => (feedbackOpen = true)}>
			<MessageSquareTextIcon aria-hidden="true" />
			Send feedback
		</DropdownMenu.Item>
		<DropdownMenu.Separator />
		<DropdownMenu.Item onSelect={account.signOut} disabled={account.signOutHeld}>
			<LogOutIcon aria-hidden="true" />
			Sign out
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<!-- No opener of its own: the menu row above opens it. -->
<FeedbackButton bind:open={feedbackOpen} onCloseAutoFocus={focusAccountTrigger}>
	{#snippet trigger()}{/snippet}
</FeedbackButton>
