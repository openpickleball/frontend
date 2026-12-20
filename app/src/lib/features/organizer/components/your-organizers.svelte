<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { LIST_ORGANIZER, TAKE_OFF_ORGANIZER } from '../listing-copy.js';
	import { MEMBERS_TITLE, RENAME } from '../members-copy.js';
	import { PLATFORMS_TITLE, YOUR_ORGANIZERS_TITLE, openCodeLine } from '../platforms-copy.js';
	import ListingDialog from './listing-dialog.svelte';
	import RenameOrganizerDialog from './rename-organizer-dialog.svelte';

	/**
	 * The account's memberships, each with its OPEN Code and the way to its own pages, and for an admin the members,
	 * the name and the public list on openpb.org. Display only.
	 */
	const memberships = $derived(session.organizers ?? []);

	/** The organizer the open dialog is for. It stays set while the dialog closes. */
	let asked = $state<OrganizerMembership | null>(null);
	let renameOpen = $state(false);
	let listingOpen = $state(false);
	/** What opened the dialog. Not every browser focuses a pressed button, so it is kept here. */
	let opener: HTMLElement | null = null;
	let section = $state<HTMLDivElement | null>(null);

	// Another account gets no dialog of this one. The key below drops what it held.
	onDestroy(
		session.onLeaveSignedIn(() => {
			renameOpen = false;
			listingOpen = false;
			asked = null;
		})
	);

	function ask(membership: OrganizerMembership, button: HTMLElement) {
		asked = membership;
		opener = button;
		renameOpen = true;
	}

	function askListing(membership: OrganizerMembership, button: HTMLElement) {
		asked = membership;
		opener = button;
		listingOpen = true;
	}

	/** A refusal can have shown that the membership is gone, and its row with it. */
	const closed = () => (opener?.isConnected ? opener : section)?.focus();
</script>

<div bind:this={section} tabindex="-1" class="outline-none">
	{#if memberships.length > 0}
		<Section title={YOUR_ORGANIZERS_TITLE}>
			<ItemGroup>
				{#each memberships as membership (membership.organizer)}
					<li>
						<Item>
							<ItemContent>
								<ItemTitle class="wrap-anywhere">{membership.name}</ItemTitle>
								<p class="text-sm text-muted">{openCodeLine(membership.organizer)}</p>
								<div class="flex flex-wrap gap-x-4">
									<Button
										variant="link"
										class="min-h-10 px-0"
										href={resolve(ROUTES.organizerPlatforms, { code: membership.organizer })}
									>
										<span>
											{PLATFORMS_TITLE}<span class="sr-only">{` for ${membership.name}`}</span>
										</span>
									</Button>
									{#if membership.role === 'admin'}
										<Button
											variant="link"
											class="min-h-10 px-0"
											href={resolve(ROUTES.organizerMembers, { code: membership.organizer })}
										>
											<span>
												{MEMBERS_TITLE}<span class="sr-only">{` for ${membership.name}`}</span>
											</span>
										</Button>
										<Button
											variant="link"
											class="min-h-10 px-0"
											onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
												ask(membership, event.currentTarget)}
										>
											<span>{RENAME}<span class="sr-only">{` ${membership.name}`}</span></span>
										</Button>
										{#if membership.verified || membership.listed}
											{@const label = membership.listed ? TAKE_OFF_ORGANIZER : LIST_ORGANIZER}
											<Button
												variant="link"
												class="min-h-10 px-0"
												aria-label={`${label}, ${membership.name}`}
												onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
													askListing(membership, event.currentTarget)}
											>
												{label}
											</Button>
										{/if}
									{/if}
								</div>
							</ItemContent>
						</Item>
					</li>
				{/each}
			</ItemGroup>
		</Section>
	{/if}
</div>

{#key session.email}
	<RenameOrganizerDialog bind:open={renameOpen} membership={asked} onclosed={closed} />
	<ListingDialog bind:open={listingOpen} membership={asked} onclosed={closed} />
{/key}
