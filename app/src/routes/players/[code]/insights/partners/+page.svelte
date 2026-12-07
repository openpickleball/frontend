<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		PartnerRecords,
		PartnerStatsView,
		PlayerProfile,
		combineSections,
		myCode,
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

<div class="pt-4">
	<Button
		variant="link"
		href={resolve(ROUTES.playerInsights, { code })}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />Insights
	</Button>
</div>

<PlayerProfile
	{code}
	{section}
	{partners}
	detail
	pageName={own ? 'Who you play well with' : 'Who they play well with'}
	loadingDelay={250}
>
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
