<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { ROUTES, parsePlayerCode } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		EveryChange,
		PlayerProfile,
		RatingHistorySeries,
		combineSections,
		myCode,
		viewerCode
	} from '#lib/features/players/index.js';
	import { addressPick } from '../address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	const code = $derived(params.code);

	// The same history the chart reads, loaded with the profile and waited for.
	const series = new RatingHistorySeries();
	const section = combineSections(series);
	// The picker, kept in the address. Insights opens on the same format.
	const pick = addressPick(
		() => resolve(ROUTES.playerInsightsHistory, { code }),
		() => data.format
	);

	// On your own page a match update opens its match, so the page needs your code: the one
	// already known, or else a read of your player. It never creates one.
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
		href={`${resolve(ROUTES.playerInsights, { code })}${pick.query}`}
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />Insights
	</Button>
</div>

<PlayerProfile {code} {section} {pick} detail pageName="Rating history" loadingDelay={250}>
	{#snippet history()}
		<EveryChange
			{series}
			format={pick.format}
			linkMatches={own}
			empty="Nothing has changed this rating yet."
		/>
	{/snippet}
</PlayerProfile>
