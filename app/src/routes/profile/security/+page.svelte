<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		ChangePasswordForm,
		ConnectedAccounts,
		OrganizerMfaPrompt,
		SetPassword,
		passkeyCount,
		session,
		twoFactorStatus
	} from '#lib/features/auth/index.js';
	import { SettingsPage } from '#lib/features/players/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';

	/** The pages this one links to. */
	type RowPath = (typeof ROUTES)['twoFactor' | 'passkeys' | 'sessions'];

	// What the two-factor row says, from the account state the layout reads: off, or on with the
	// methods it has. Nothing while unknown.
	const twoFactor = $derived(twoFactorStatus(session));
	// How many passkeys the account has. Nothing while unknown.
	const passkeys = $derived(passkeyCount(session.passkeys));
</script>

<svelte:head>
	<title>Password and security · OPEN Pickleball</title>
</svelte:head>

<!-- A row that opens another page, with a chevron, as on Profile. -->
{#snippet pageRow(path: RowPath, title: string, description: string | null)}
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

<SettingsPage title="Password and security">
	{#if session.isSignedIn}
		<!-- With no password and no two-factor, the first password comes from an emailed link. -->
		{#if session.passwordless && session.mfaEnrolled !== true}
			<SetPassword />
		{:else}
			<ChangePasswordForm />
		{/if}
		<!-- A new one for another account, so nothing of the last one's stays. -->
		{#key session.email}
			<ConnectedAccounts />
		{/key}

		<Section title="Two-factor and devices">
			<!-- The organizer callout sits above the rows, next to the two-factor row it is about. -->
			<OrganizerMfaPrompt class="mb-8" />
			<ItemGroup>
				{@render pageRow(ROUTES.twoFactor, 'Two-factor authentication', twoFactor)}
				{@render pageRow(ROUTES.passkeys, 'Passkeys', passkeys)}
				{@render pageRow(ROUTES.sessions, 'Signed-in devices', null)}
			</ItemGroup>
		</Section>
	{/if}
</SettingsPage>
