<script lang="ts">
	import { PUBLIC_STATUS_URL } from '$app/env/public';
	import { resolve } from '$app/paths';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import MailIcon from '@lucide/svelte/icons/mail';
	import MessageSquareTextIcon from '@lucide/svelte/icons/message-square-text';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		DeleteAccountDialog,
		OrganizerMfaPrompt,
		SignOutButton,
		session
	} from '#lib/features/auth/index.js';
	import { CREATE_CLUB, CREATE_CLUB_HINT } from '#lib/features/clubs/index.js';
	import { DevicePushSetting } from '#lib/features/notifications/index.js';
	import { BECOME_ORGANIZER, BECOME_ORGANIZER_HINT } from '#lib/features/organizer/index.js';
	import { EmailSettings } from '#lib/features/players/index.js';
	import { SimpleViewSetting, simpleView } from '#lib/features/simple-view/index.js';
	import { APP_COMMIT, APP_VERSION, versionLabel } from '#lib/ui/app-version.js';
	import { FeedbackButton } from '#lib/ui/feedback/index.js';
	import { HELP_EMAIL, HELP_LINKS, type HelpLink } from '#lib/ui/help.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { NEW_TAB, PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';
	import { Section, sectionClass } from '#lib/ui/section/index.js';

	/** The settings pages under Profile. */
	type SettingsPath = (typeof ROUTES)[
		| 'profileDetails'
		| 'security'
		| 'profilePrivacy'
		| 'connectedApps'
		| 'profileData'
		| 'organizerNew'
		| 'clubNew'];
</script>

<svelte:head>
	<title>Settings · OPEN Pickleball</title>
</svelte:head>

<!-- A row that opens a settings page, with a chevron. -->
{#snippet pageRow(path: SettingsPath, title: string, description: string | null)}
	<li>
		<Item>
			{#snippet child({ props })}
				<a href={resolve(path)} {...props}>
					<ItemContent>
						<ItemTitle>{title}</ItemTitle>
						{#if description}<ItemDescription>{description}</ItemDescription>{/if}
					</ItemContent>
					<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
				</a>
			{/snippet}
		</Item>
	</li>
{/snippet}

<!-- A row that opens an OPEN page outside the app in a new tab, as the footer links do. -->
{#snippet externalRow(href: string, title: string)}
	<li>
		<Item>
			{#snippet child({ props })}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- OPEN pages outside the app, resolve() is for app routes -->
				<a {href} target="_blank" rel="noopener" {...props}>
					<ItemContent>
						<ItemTitle>{title}<span class="sr-only">{NEW_TAB}</span></ItemTitle>
					</ItemContent>
					<ItemActions><ExternalLinkIcon aria-hidden="true" /></ItemActions>
				</a>
			{/snippet}
		</Item>
	</li>
{/snippet}

<!-- A row that writes an email for help. A mailto link opens the mail app, so no new tab. -->
{#snippet helpRow({ href, title }: HelpLink)}
	<li>
		<Item>
			{#snippet child({ props })}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an email address, resolve() is for app routes -->
				<a {href} {...props}>
					<ItemContent>
						<ItemTitle>{title}</ItemTitle>
						<ItemDescription>Email {HELP_EMAIL}</ItemDescription>
					</ItemContent>
					<ItemActions><MailIcon aria-hidden="true" /></ItemActions>
				</a>
			{/snippet}
		</Item>
	</li>
{/snippet}

<!-- Settings: Display (where Simple view is offered), Account, Notifications (where the device has web push), Emails (for an account with a player), Privacy, Your data, Help and about, Sign out. The code and your public profile are on Home. -->
<div class="pt-4">
	<h1 class="page-title">Settings</h1>
</div>

<div>
	{#if session.isSignedIn}
		<!-- First, so the note after turning Simple view off shows at the top. -->
		<SimpleViewSetting />

		<Section title="Account">
			<!-- The organizer callout sits above the rows. Password and security has the two-factor row. -->
			<OrganizerMfaPrompt class="mb-8" />
			<ItemGroup>
				{@render pageRow(ROUTES.profileDetails, 'Profile details', 'Name, email, city and region')}
				{@render pageRow(
					ROUTES.security,
					'Password and security',
					'Password, two-factor and signed-in devices'
				)}
			</ItemGroup>
		</Section>

		<DevicePushSetting />

		<!-- Another account gets its own, so a late answer for the one that left never shows. -->
		{#key session.email}
			<EmailSettings />
		{/key}

		<Section title="Privacy">
			<ItemGroup>
				{@render pageRow(ROUTES.profilePrivacy, 'Profile visibility', 'What other players can see')}
				{@render pageRow(
					ROUTES.connectedApps,
					'Connected apps',
					'Apps linked to your OPEN account'
				)}
			</ItemGroup>
		</Section>

		<Section title="Your data">
			<ItemGroup>
				{@render pageRow(
					ROUTES.profileData,
					'Copy of your data',
					'How to get a copy of what OPEN holds'
				)}
				<li>
					<DeleteAccountDialog>
						{#snippet trigger({ props })}
							<Item class="cursor-pointer">
								{#snippet child({ props: rowProps })}
									<button {...props} {...rowProps}>
										<ItemContent>
											<ItemTitle>Delete your account</ItemTitle>
											<ItemDescription>What goes, what stays, and how to confirm</ItemDescription>
										</ItemContent>
										<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
									</button>
								{/snippet}
							</Item>
						{/snippet}
					</DeleteAccountDialog>
				</li>
			</ItemGroup>
		</Section>

		<Section title="Help and about">
			<ItemGroup>
				<li>
					<!-- From 1024px the side nav foot has Send feedback too. -->
					<FeedbackButton>
						{#snippet trigger({ props })}
							<Item class="cursor-pointer">
								{#snippet child({ props: rowProps })}
									<button {...props} {...rowProps}>
										<ItemContent>
											<ItemTitle>Send feedback</ItemTitle>
											<ItemDescription>Tell us what works and what doesn't</ItemDescription>
										</ItemContent>
										<ItemActions><MessageSquareTextIcon aria-hidden="true" /></ItemActions>
									</button>
								{/snippet}
							</Item>
						{/snippet}
					</FeedbackButton>
				</li>
				<!-- For every player, members too: an account may create more than one organizer or club. -->
				{@render pageRow(ROUTES.organizerNew, BECOME_ORGANIZER, BECOME_ORGANIZER_HINT)}
				{@render pageRow(ROUTES.clubNew, CREATE_CLUB, CREATE_CLUB_HINT)}
				<!-- Organizer help shows to members only. It hides a link, it is not a security check. -->
				{#each HELP_LINKS.filter((link) => session.isOrganizer || !link.organizersOnly) as link (link.href)}
					{@render helpRow(link)}
				{/each}
				{@render externalRow(TERMS_URL, 'Terms of Service')}
				{@render externalRow(PRIVACY_URL, 'Privacy Policy')}
				{@render externalRow(PUBLIC_STATUS_URL, 'Status')}
				<!-- English is the only language, so the row shows it and opens nothing (frontend#279). -->
				<li>
					<Item>
						<ItemContent>
							<ItemTitle>Language</ItemTitle>
						</ItemContent>
						<ItemActions class="text-base" data-testid="app-language">English</ItemActions>
					</Item>
				</li>
				<li>
					<Item>
						<ItemContent>
							<ItemTitle>App version</ItemTitle>
						</ItemContent>
						<ItemActions class="text-base" data-testid="app-version">
							{versionLabel(APP_VERSION, APP_COMMIT)}
						</ItemActions>
					</Item>
				</li>
			</ItemGroup>
		</Section>

		<!-- From 1024px the side nav foot has Sign out, so it is not shown twice. The Simple layout has
			no side nav, so there it shows at every width. -->
		<div class={[sectionClass, !simpleView.active && 'lg:hidden']}>
			<SignOutButton />
		</div>
	{/if}
</div>
