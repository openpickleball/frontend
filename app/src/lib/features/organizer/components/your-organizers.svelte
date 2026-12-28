<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import { ROUTES } from '#lib/domain/index.js';
	import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { CLOSE_ORGANIZER, closeLabel } from '../close-copy.js';
	import { isClosing } from '../closes-out.svelte.js';
	import { LIST_ORGANIZER, TAKE_OFF_ORGANIZER } from '../listing-copy.js';
	import { MEMBERS_TITLE, RENAME } from '../members-copy.js';
	import { PLATFORMS_TITLE, YOUR_ORGANIZERS_TITLE, openCodeLine } from '../platforms-copy.js';
	import { APPLY, applyLabel, notVerifiedYet } from '../verification-copy.js';
	import CloseOrganizerDialog from './close-organizer-dialog.svelte';
	import ListingDialog from './listing-dialog.svelte';
	import RenameOrganizerDialog from './rename-organizer-dialog.svelte';

	/**
	 * The account's memberships, each with its OPEN Code and the way to its own pages, and for an admin the members,
	 * the name and the public list on openpb.org. An organizer that isn't verified, with no open request, has a notice in
	 * its row, with Apply for an admin, and Close organizer as the row's last control. Display only.
	 */
	let { onlast }: { /** The last one was closed, and the page stays. */ onlast?: () => void } =
		$props();

	const memberships = $derived(session.organizers ?? []);

	/** The organizer the rename or the close is for. It stays set while the dialog closes. */
	let asked = $state<OrganizerMembership | null>(null);
	let renameOpen = $state(false);
	let closeOpen = $state(false);
	let listingOpen = $state(false);
	let listing = $state<ReturnType<typeof ListingDialog> | null>(null);
	/** The code of the organizer whose listing is being read, before its dialog opens. */
	let checking = $state<string | null>(null);
	/** What opened the dialog. Not every browser focuses a pressed button, so it is kept here. */
	let opener: HTMLElement | null = null;
	let section = $state<HTMLDivElement | null>(null);

	// Another account gets no dialog of this one. The key below drops what it held.
	onDestroy(
		session.onLeaveSignedIn(() => {
			renameOpen = false;
			closeOpen = false;
			listingOpen = false;
			checking = null;
			asked = null;
		})
	);

	function ask(membership: OrganizerMembership, button: HTMLElement) {
		asked = membership;
		opener = button;
		renameOpen = true;
	}

	function askClose(membership: OrganizerMembership, button: HTMLElement) {
		if (isClosing(membership.organizer)) return;
		asked = membership;
		opener = button;
		closeOpen = true;
	}

	async function askListing(membership: OrganizerMembership, button: HTMLElement) {
		const account = session.email;
		if (await listing?.ask(membership)) {
			opener = button;
			return;
		}
		if (session.email !== account) return;
		// What was read can have moved the button or taken it away, and focus with it.
		await tick();
		if (document.activeElement === document.body) (button.isConnected ? button : section)?.focus();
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
											{const label = $derived(
												membership.listed ? TAKE_OFF_ORGANIZER : LIST_ORGANIZER
											)}
											<Button
												variant="link"
												class="min-h-10 px-0"
												aria-label={`${label}, ${membership.name}`}
												aria-disabled={checking !== null}
												aria-busy={checking === membership.organizer}
												onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
													askListing(membership, event.currentTarget)}
											>
												{label}
											</Button>
										{/if}
									{/if}
								</div>
								{#if !membership.verified && !membership.verification_requested}
									<!-- With large text on a phone the notice's words go under its icon (frontend#862). -->
									<div class="@container mt-2">
										<Alert>
											<ClockIcon aria-hidden="true" />
											<AlertTitle class="wrap-anywhere">
												{notVerifiedYet(membership.name)}
											</AlertTitle>
											<!-- Display only: the backend decides who may apply, and refuses anyone but an admin. -->
											{#if membership.role === 'admin'}
												<AlertDescription>
													<Button
														variant="outline"
														size="sm"
														href={resolve('/organizer/verification/[code]', {
															code: membership.organizer
														})}
														aria-label={applyLabel(membership.name)}
													>
														{APPLY}
													</Button>
												</AlertDescription>
											{/if}
										</Alert>
									</div>
									<!-- Display only, as Apply is. The backend also refuses one with an Event or a platform. -->
									{#if membership.role === 'admin'}
										<div class="mt-2">
											<Button
												variant="link"
												class="min-h-10 px-0"
												aria-label={closeLabel(membership.name)}
												aria-disabled={isClosing(membership.organizer)}
												onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
													askClose(membership, event.currentTarget)}
											>
												{CLOSE_ORGANIZER}
											</Button>
										</div>
									{/if}
								{/if}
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
	<CloseOrganizerDialog bind:open={closeOpen} membership={asked} onclosed={closed} {onlast} />
	<ListingDialog bind:this={listing} bind:open={listingOpen} bind:checking onclosed={closed} />
{/key}
