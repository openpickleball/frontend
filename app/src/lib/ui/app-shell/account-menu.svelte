<script lang="ts">
	import UserIcon from '@lucide/svelte/icons/user';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import { resolve } from '$app/paths';
	import { Avatar, AvatarFallback } from '#lib/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/ui/dropdown-menu/index.js';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import {
		EDIT_DETAILS_ITEM,
		SETTINGS_ITEM,
		accountCurrent,
		focusAccountTrigger,
		isCurrent,
		type AccountInfo
	} from './nav.js';

	/**
	 * The foot of the side nav: the player's initials and name, opening a menu upwards with Edit
	 * details, Settings, Send feedback and Sign out. The button looks current on Settings pages
	 * and Edit details; inside the menu, Edit details is current on Profile details and Settings on
	 * the other settings pages. Feedback and the sign out warning are dialogs that live outside the
	 * menu, which unmounts when it closes.
	 */
	let { pathname, account }: { pathname: string; account: AccountInfo } = $props();

	let feedbackOpen = $state(false);
	const onDetails = $derived(isCurrent(EDIT_DETAILS_ITEM, pathname));
	const inSettings = $derived(isCurrent(SETTINGS_ITEM, pathname));
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		data-current={accountCurrent(pathname) || undefined}
		data-testid="account-button"
		data-account-trigger=""
		class="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-full p-2 text-left text-base text-secondary hover:bg-sidebar-accent data-current:bg-sidebar-accent data-current:font-semibold data-current:ring-1 data-current:ring-sidebar-border data-[state=open]:bg-sidebar-accent"
	>
		<Avatar aria-hidden="true">
			<AvatarFallback>
				{#if account.initials}{account.initials}{:else}<UserIcon
						class="size-4"
						aria-hidden="true"
					/>{/if}
			</AvatarFallback>
		</Avatar>
		<span class="min-w-0 flex-1 truncate">
			{account.name}<span class="sr-only">, account menu</span>
		</span>
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start">
		<DropdownMenu.Item data-current={onDetails || undefined}>
			{#snippet child({ props })}
				<a
					{...props}
					href={resolve(EDIT_DETAILS_ITEM.href)}
					aria-current={onDetails ? 'page' : undefined}
				>
					<PencilIcon aria-hidden="true" />
					Edit details
				</a>
			{/snippet}
		</DropdownMenu.Item>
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
		<DropdownMenu.Item onSelect={() => (feedbackOpen = true)}>
			<MessageSquareTextIcon aria-hidden="true" />
			Send feedback
		</DropdownMenu.Item>
		<DropdownMenu.Separator />
		<DropdownMenu.Item onSelect={account.signOut}>
			<LogOutIcon aria-hidden="true" />
			Sign out
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<!-- No opener of its own: the menu row above opens it. -->
<FeedbackButton bind:open={feedbackOpen} onCloseAutoFocus={focusAccountTrigger}>
	{#snippet trigger()}{/snippet}
</FeedbackButton>
