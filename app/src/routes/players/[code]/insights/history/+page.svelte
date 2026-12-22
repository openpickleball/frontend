<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import {
		EveryChange,
		PlayerDetail,
		PlayerProfile,
		RatingHistorySeries,
		combineSections,
		fetchRatingHistory,
		pageOwner,
		playerTrail
	} from '#lib/features/players/index.js';
	import { addressPick } from '../address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	const code = $derived(params.code);
	// Whose page it is, and whether it is the preview of what other players see (`?preview=1`,
	// frontend#467). It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });

	// The same history the chart reads, loaded with the profile and waited for.
	const series = new RatingHistorySeries((code, offset, limit) =>
		fetchRatingHistory(code, offset, { limit, viewAs: owner.viewAs })
	);
	const section = combineSections(series);
	// The picker, kept in the address. Insights opens on the same format.
	const pick = addressPick(
		() => resolve(ROUTES.playerInsightsHistory, { code }),
		() => data.format,
		(query) => owner.query(query)
	);
</script>

<PlayerProfile
	{code}
	{section}
	{pick}
	detail={PlayerDetail}
	pageName="Rating history"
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
						href: `${resolve(ROUTES.playerInsights, { code })}${owner.query(pick.query)}`
					},
					{ label: 'Rating history' }
				]
			})}
		/>
	{/snippet}
	{#snippet history()}
		<!-- Only your own view opens the match of a change. -->
		<EveryChange
			{series}
			format={pick.format}
			linkMatches={owner.yours}
			empty="Nothing has changed this rating yet."
		/>
	{/snippet}
</PlayerProfile>
