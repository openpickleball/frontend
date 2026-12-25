<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import {
		HeadToHeadView,
		PartnerStatsView,
		PlayerDetail,
		PlayerProfile,
		myCode,
		playerTrail,
		ownPlayerCode,
		viewerCode
	} from '#lib/features/players/index.js';
	import { addressPick } from '../insights/address-pick.svelte.js';
	import { sendOn } from '../../../send-on.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	// A navigation that only changes the picked format hands the page a new `params` object, so
	// give the profile a value that only changes with the code itself.
	const code = $derived(params.code);

	// Your record with the player is read from your side with your code. The player's partners
	// feed its "You with them as partner" group. Both load with the profile and are waited for, so
	// the page never shows one and then a 404 takes it away. A failed read shows with Try again.
	const partners = new PartnerStatsView();
	const headToHead = new HeadToHeadView({ viewer: () => ownPlayerCode(myCode.code) });
	// Singles or Doubles, kept in the address like the Insights pages (frontend#408).
	const pick = addressPick(
		() => resolve(ROUTES.playerCompare, { code }),
		() => data.format
	);

	// Comparing with yourself has nothing to show, so a direct link to your own compare page goes
	// to your own Insights page instead, replacing the address. Only once your code is known.
	let yourself = $state<string | null>(null);
	$effect(() => {
		const them = parsePlayerCode(code);
		let live = true;
		untrack(() => {
			void viewerCode(myCode.code).then((mine) => {
				if (live && them.ok && them.value === mine) yourself = mine;
			});
		});
		return () => {
			live = false;
			yourself = null;
		};
	});
	sendOn(() =>
		yourself ? `${resolve(ROUTES.playerInsights, { code: yourself })}${pick.query}` : null
	);
</script>

<PlayerProfile
	{code}
	{pick}
	{partners}
	{headToHead}
	detail={PlayerDetail}
	pageName="Compare"
	loadingDelay={250}
>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own: false,
				code,
				name: profile?.displayName ?? null,
				steps: [{ label: 'Compare' }]
			})}
		/>
	{/snippet}
</PlayerProfile>
