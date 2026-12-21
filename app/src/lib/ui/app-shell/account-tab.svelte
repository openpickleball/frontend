<script lang="ts">
	import UserIcon from '@lucide/svelte/icons/user';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import ALargeSmallIcon from '@lucide/svelte/icons/a-large-small';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import { resolve } from '$app/paths';
	import { Avatar, AvatarFallback, AvatarImage } from '#lib/ui/avatar/index.js';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import * as Sheet from '#lib/ui/sheet/index.js';
	import * as Sidebar from '#lib/ui/sidebar/index.js';
	import {
		SETTINGS_ITEM,
		accountCurrent,
		focusAccountTrigger,
		isCurrent,
		type AccountInfo
	} from './nav.js';

	/**
	 * The last tab of the tab bar below 1024px: the player's initials, named "Account" for a screen
	 * reader. It opens a sheet from the bottom with the same items as the side nav's account menu, in
	 * the same order. The Sheet traps focus, closes on Escape, its close button or the overlay, and
	 * gives focus back to the tab. Feedback and the sign out warning are dialogs outside the sheet.
	 */
	let { pathname, account }: { pathname: string; account: AccountInfo } = $props();

	let open = $state(false);
	let feedbackOpen = $state(false);
	const inSettings = $derived(isCurrent(SETTINGS_ITEM, pathname));
	const current = $derived(accountCurrent(pathname));

	// Close the sheet first, then run the action, so its dialog is not stacked on the sheet.
	function then(action: () => void) {
		open = false;
		action();
	}
</script>

<Sheet.Root bind:open>
	<Sheet.Trigger>
		{#snippet child({ props })}
			<button
				{...props}
				data-current={current || undefined}
				data-testid="account-tab"
				data-account-trigger=""
				class="group flex items-center justify-center focus-visible:-outline-offset-6"
			>
				<!-- A new Avatar per picture: bits-ui would keep an old "loaded" and hide the initials. -->
				{#key account.picture}
					<Avatar
						aria-hidden="true"
						class="size-7 text-muted group-hover:text-secondary group-data-current:text-secondary group-data-current:after:border-2 group-data-current:after:border-secondary"
					>
						{#if account.picture}
							<AvatarImage src={account.picture} alt="" />
						{/if}
						<AvatarFallback class="text-xs">
							{#if account.initials}{account.initials}{:else}<UserIcon
									class="size-4"
									aria-hidden="true"
								/>{/if}
						</AvatarFallback>
					</Avatar>
				{/key}
				<span class="sr-only">Account</span>
			</button>
		{/snippet}
	</Sheet.Trigger>
	<Sheet.Content side="bottom" class="max-h-svh overflow-y-auto">
		<!-- As tall as the close button (min-h-11 in ui/sheet), so the title lines up with it. -->
		<Sheet.Header>
			<Sheet.Title>{account.name}</Sheet.Title>
		</Sheet.Header>
		<!-- Pulled left so the icons line up with the title, as in the side nav. -->
		<Sidebar.Menu class="-ml-3.5 w-auto gap-1">
			<Sidebar.MenuItem>
				<Sidebar.MenuButton isActive={inSettings}>
					{#snippet child({ props })}
						<a
							{...props}
							href={resolve(SETTINGS_ITEM.href)}
							aria-current={inSettings ? 'page' : undefined}
							onclick={() => (open = false)}
						>
							<SettingsIcon aria-hidden="true" />
							Settings
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
			{#if account.simpleView}
				{@const turnOn = account.simpleView}
				<Sidebar.MenuItem>
					<Sidebar.MenuButton onclick={() => then(turnOn)}>
						<ALargeSmallIcon aria-hidden="true" />
						Simple view
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
			{/if}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton onclick={() => then(() => (feedbackOpen = true))}>
					<MessageSquareTextIcon aria-hidden="true" />
					Send feedback
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
			<li aria-hidden="true" class="my-2 h-px bg-line"></li>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					aria-disabled={account.signOutHeld}
					onclick={() => !account.signOutHeld && then(account.signOut)}
				>
					<LogOutIcon aria-hidden="true" />
					Sign out
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sheet.Content>
</Sheet.Root>

<!-- No opener of its own: the sheet row above opens it. -->
<FeedbackButton bind:open={feedbackOpen} onCloseAutoFocus={focusAccountTrigger}>
	{#snippet trigger()}{/snippet}
</FeedbackButton>
