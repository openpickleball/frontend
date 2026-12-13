<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		HeadToHeadView,
		PartnerStatsView,
		PlayerProfile,
		combineSections,
		myCode,
		ownPlayerCode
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
