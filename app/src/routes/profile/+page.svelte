<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { ROUTES } from '#lib/domain/index.js';
	import { ProfileView, myCode } from '#lib/features/players/index.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
</script>

<svelte:head>
	<title>Profile · OPEN Pickleball</title>
</svelte:head>

<!-- The profile page: the code line, then what describes the player. Settings has the rest. -->
<ProfileView>
	{#if session.isSignedIn}
		<Section title="About you">
			<ItemGroup>
				<li>
					<Item>
						{#snippet child({ props })}
							<a href={resolve(ROUTES.profileDetails)} {...props}>
								<ItemContent>
									<ItemTitle>Profile details</ItemTitle>
									<ItemDescription>Name, email, city and region</ItemDescription>
								</ItemContent>
								<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
							</a>
						{/snippet}
					</Item>
				</li>
				{#if myCode.status === 'ready' && myCode.code}
					<li>
						<Item>
							{#snippet child({ props })}
								<a href={resolve(ROUTES.player, { code: myCode.code! })} {...props}>
									<ItemContent>
										<ItemTitle>View your profile</ItemTitle>
										<ItemDescription>See your page as other players do</ItemDescription>
									</ItemContent>
									<ItemActions><ChevronRightIcon aria-hidden="true" /></ItemActions>
								</a>
							{/snippet}
						</Item>
					</li>
				{/if}
			</ItemGroup>
		</Section>
	{/if}
</ProfileView>
