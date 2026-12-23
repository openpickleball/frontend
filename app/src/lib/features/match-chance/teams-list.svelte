<script lang="ts">
	import { ItemGroup } from '#lib/ui/item/index.js';
	import { EVEN_TITLE, NO_ESTIMATE, groupWords } from './copy.js';
	import { byEvenness, type Pairing } from './even-teams.js';

	/** The ways to split: grouped from most to least even, or as picked when they can't be compared. */
	let {
		pairings,
		compared,
		nameOf
	}: { pairings: readonly Pairing[]; compared: boolean; nameOf: (code: string) => string } =
		$props();

	const uid = $props.id();
	const groups = $derived(compared ? byEvenness(pairings) : []);
	const words = $derived(groupWords(groups.map((group) => group.length)));
</script>

{#snippet way({ partner, opponents, winPercent }: Pairing)}
	<!-- Wraps, so with large text the percentage goes under the names. -->
	<li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
		<div class="min-w-0 flex-1 basis-48">
			<p class="font-medium break-words text-secondary">You and {nameOf(partner)}</p>
			<p class="break-words text-muted">against {opponents.map(nameOf).join(' and ')}</p>
		</div>
		{#if winPercent === null}
			<p class="text-muted">{NO_ESTIMATE}</p>
		{:else}
			<p class="text-3xl font-semibold text-secondary tabular-nums">{winPercent}%</p>
		{/if}
	</li>
{/snippet}

{#if compared}
	{#each groups as group, index (index)}
		<h3 id="{uid}-{index}" class="mt-8 text-base font-semibold text-secondary">
			{words[index].label}
		</h3>
		{#if words[index].equal}
			<p class="mt-1 max-w-md text-muted">{words[index].equal}</p>
		{/if}
		<ItemGroup aria-labelledby="{uid}-{index}">
			{#each group as pairing (pairing.partner)}{@render way(pairing)}{/each}
		</ItemGroup>
	{/each}
{:else}
	<ItemGroup class="mt-4" aria-label={EVEN_TITLE}>
		{#each pairings as pairing (pairing.partner)}{@render way(pairing)}{/each}
	</ItemGroup>
{/if}
