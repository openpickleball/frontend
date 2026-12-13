<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import {
		PartnerRecords,
		PartnerStatsView,
		PlayerProfile,
		combineSections,
		myCode,
		playerTrail,
		viewerCode
	} from '#lib/features/players/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const code = $derived(params.code);

	// The partners, loaded with the profile and waited for.
	const partners = new PartnerStatsView();
	const section = combineSections(partners);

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

<PlayerProfile {code} {section} {partners} detail pageName="Partners" loadingDelay={250}>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own,
				code,
				name: profile?.displayName ?? null,
				steps: [
					{ label: 'Insights', href: resolve(ROUTES.playerInsights, { code }) },
					{ label: 'Partners' }
				]
			})}
		/>
	{/snippet}
	{#snippet history(profile)}
		<PartnerRecords
			view={partners}
			name={profile.displayName}
			intro={own
				? 'Your record with each partner you have played doubles with.'
				: `${profile.displayName}'s record with each doubles partner.`}
		/>
	{/snippet}
</PlayerProfile>
