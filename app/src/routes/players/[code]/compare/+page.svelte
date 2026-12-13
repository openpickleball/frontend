<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		HeadToHeadView,
		PartnerStatsView,
		PlayerProfile,
		combineSections,
		myCode,
		ownPlayerCode,
		viewerCode
	} from '#lib/features/players/index.js';
	import { addressPick } from '../insights/address-pick.svelte.js';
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
	const section = combineSections(partners, headToHead);
	// Singles or Doubles, kept in the address like the Insights pages (frontend#408).
	const pick = addressPick(
		() => resolve(ROUTES.playerCompare, { code }),
		() => data.format
	);

	// Comparing with yourself has nothing to show, so a direct link to your own compare page goes
	// to your own Insights page instead, replacing the address. Only once your code is known.
	$effect(() => {
		const them = parsePlayerCode(code);
		let live = true;
		untrack(() => {
			void viewerCode(myCode.code).then((mine) => {
				if (!live || mine === null || !them.ok || them.value !== mine) return;
				// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved just above, then the pick's query is added
				void goto(`${resolve(ROUTES.playerInsights, { code: mine })}${pick.query}`, {
					replaceState: true
				});
			});
		});
		return () => {
			live = false;
		};
	});
</script>

<div class="pt-4">
	<!-- The one fixed parent: the player's profile. -->
	<Button
		variant="link"
		href={resolve(ROUTES.player, { code })}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />Profile
	</Button>
</div>

<PlayerProfile
	{code}
	{section}
	{pick}
	{partners}
	{headToHead}
	detail
	pageName="Compare"
	loadingDelay={250}
/>
