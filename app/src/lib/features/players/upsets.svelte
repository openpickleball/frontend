<script lang="ts">
	import { tick } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import HighlightRow from './highlight-row.svelte';
	import {
		UPSETS_TITLE,
		UPSETS_WON,
		newestListed,
		upsetsLost,
		upsetsNote,
		upsetRow,
		upsetsSummary,
		upsetsUnlock
	} from './highlights.js';
	import type { Highlights } from './types.js';

	/**
	 * "Upsets" in "Highlights" (frontend#799): the ones you won, then the ones that went to the other
	 * side, in the same look. The first 3 of each show, and Show all shows the rest of the list.
	 */
	let { highlights }: { highlights: Highlights } = $props();

	const part = $derived(highlights.upsets);
	const format = $derived(highlights.format);

	/** Rows of a list shown before Show all. */
	const FIRST = 3;

	const lists = $derived([
		{ key: 'won' as const, title: UPSETS_WON, matches: part.won, count: part.wonCount },
		{ key: 'lost' as const, title: upsetsLost(format), matches: part.lost, count: part.lostCount }
	]);
	const all = $state({ won: false, lost: false });
	const id = $props.id();

	// Focus moves to the first row Show all added, so a keyboard or screen reader player reads on
	// from there.
	async function showAll(key: 'won' | 'lost') {
		all[key] = true;
		await tick();
		document.getElementById(`${id}-${key}-${FIRST}`)?.focus();
	}
</script>

<ChartGroup
	title={UPSETS_TITLE}
	state={part.state === 'ready' ? 'full' : 'empty'}
	summary={upsetsSummary(part, format)}
	unlock={upsetsUnlock(format)}
	note={upsetsNote(highlights)}
>
	{#each lists as { key, title, matches, count } (key)}
		{#if matches.length > 0}
			{const closed = $derived(!all[key] && matches.length > FIRST)}
			<div class="grid min-w-0 grid-cols-1 gap-2">
				<p id="{id}-{key}" class="text-sm font-semibold text-secondary">{title}</p>
				<ul class="divide-y divide-line" aria-labelledby="{id}-{key}">
					{#each closed ? matches.slice(0, FIRST) : matches as match, index (match.code)}
						<HighlightRow {match} text={upsetRow(match, format)} id="{id}-{key}-{index}" />
					{/each}
				</ul>
				{#if closed}
					<div>
						<Button variant="outline" size="sm" onclick={() => showAll(key)}>
							Show all<span class="sr-only"> {title.charAt(0).toLowerCase() + title.slice(1)}</span>
						</Button>
					</div>
				{:else if count > matches.length}
					<p class="text-sm text-muted">{newestListed(matches.length)}</p>
				{/if}
			</div>
		{/if}
	{/each}
</ChartGroup>
