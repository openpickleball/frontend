<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import {
		PartnerStatsView,
		PlayerProfile,
		PlayerRatingHistory,
		PlayerStatsView,
		RatingHistorySeries,
		combineSections,
		myCode,
		playerTrail,
		viewerCode
	} from '#lib/features/players/index.js';
	import { addressPick } from './address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	// A navigation that only changes the picked format hands the page a new `params` object. The
	// profile loads again when the code it is given changes, so give it a value that only changes
	// with the code itself.
	const code = $derived(params.code);

	// The rating history, the stats and the partners, each loaded with the profile and waited for,
	// so the page never shows one and then a 404 takes it away. The partners feed the "Partner
	// stats" link.
	const series = new RatingHistorySeries();
	const stats = new PlayerStatsView();
	const partners = new PartnerStatsView();
	const section = combineSections(series, stats, partners);
	// One picker for everything below it: Singles or Doubles, kept in the address (frontend#408).
	const pick = addressPick(
		() => resolve(ROUTES.playerInsights, { code }),
		() => data.format
	);

	// Your own page links each chart point to its match, so the page needs your code: the one already known, or else a read of your player. It never creates one.
	let mine = $state<string | null>(null);
	$effect(() => {
		const known = myCode.code;
		let live = true;
		untrack(() => {
			void viewerCode(known).then((code) => {
				if (live) mine = code;
			});
		});
		return () => {
			live = false;
		};
	});

	const own = $derived.by(() => {
		const parsed = parsePlayerCode(code);
		return mine !== null && parsed.ok && parsed.value === mine;
	});
</script>

<PlayerProfile
	{code}
	{section}
	{pick}
	{stats}
	{partners}
	detail
	pageName="Insights"
	loadingDelay={250}
>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own,
				code,
				name: profile?.displayName ?? null,
				steps: [{ label: 'Insights' }]
			})}
		/>
	{/snippet}
	{#snippet history(profile)}
		<PlayerRatingHistory {series} player={profile.code} {mine} format={pick.format}>
			{#snippet aside()}
				<!-- Only when the picked format has a change to list. -->
				{#if series.items.some((change) => change.format === pick.format)}
					<SectionLink href={`${resolve(ROUTES.playerInsightsHistory, { code })}${pick.query}`}>
						All changes
					</SectionLink>
				{/if}
			{/snippet}
		</PlayerRatingHistory>
	{/snippet}
	{#snippet statsAside()}
		<!-- Partner records are doubles only, and only with a partner to show. -->
		{#if pick.format === 'doubles' && (partners.stats?.partners.length ?? 0) > 0}
			<SectionLink href={resolve(ROUTES.playerInsightsPartners, { code })}>
				Partner stats
			</SectionLink>
		{/if}
	{/snippet}
</PlayerProfile>
