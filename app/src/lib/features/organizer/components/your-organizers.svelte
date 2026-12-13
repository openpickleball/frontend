<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { PLATFORMS_TITLE, YOUR_ORGANIZERS_TITLE } from '../platforms-copy.js';

	/** The account's memberships, each with the way to its own pages. Display only. */
	const memberships = $derived(session.organizers ?? []);
</script>

{#if memberships.length > 0}
	<Section title={YOUR_ORGANIZERS_TITLE}>
		<ItemGroup>
			{#each memberships as membership (membership.organizer)}
				<li>
					<Item>
						<ItemContent>
							<ItemTitle>{membership.name}</ItemTitle>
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
							</div>
						</ItemContent>
					</Item>
				</li>
			{/each}
		</ItemGroup>
	</Section>
{/if}
