<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import {
		FormatPick,
		PartnerRecords,
		PartnerStatsView,
		PlayerProfile,
		combineSections,
		fetchPartnerStats,
		pageOwner,
		playerTrail
	} from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	const code = $derived(params.code);
	// Whose page it is, and whether it is the preview of what other players see (`?preview=1`,
	// frontend#467). It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });

	// The partners, loaded with the profile and waited for.
	const partners = new PartnerStatsView((code) =>
		fetchPartnerStats(code, { viewAs: owner.viewAs })
	);
	const section = combineSections(partners);
	// Partners are doubles only: the switcher shows Doubles with Singles off, and the pick is not
	// read from the address, so a stray ?format=singles changes nothing (frontend#620).
	const pick = new FormatPick({ format: 'doubles', breakdown: false });
</script>

<PlayerProfile
	{code}
	{section}
	{partners}
	{pick}
	fixedPick
	detail
	pageName="Partners"
	loadingDelay={250}
	{owner}
>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own: owner.yours,
				code,
				name: profile?.displayName ?? null,
				steps: [
					{
						label: 'Insights',
						href: `${resolve(ROUTES.playerInsights, { code })}${owner.query('')}`
					},
					{ label: 'Partners' }
				]
			})}
		/>
	{/snippet}
	{#snippet history(profile)}
		<PartnerRecords
			view={partners}
			name={profile.displayName}
			intro={owner.yours
				? 'Your record with each partner you have played doubles with.'
				: `${profile.displayName}'s record with each doubles partner.`}
		/>
	{/snippet}
</PlayerProfile>
