<script lang="ts">
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import {
		GAPS_COLUMNS,
		GAPS_TITLE,
		gapName,
		gapRows,
		gapText,
		gapsCaption,
		gapsState,
		gapsSummary,
		gapsUnlock,
		hasBar,
		strongestFirst
	} from './highlights.js';
	import TwoPartBar from './two-part-bar.svelte';
	import type { Highlights } from './types.js';

	/**
	 * "Results by opponent strength" in "Highlights" (frontend#799): the five groups the backend sent,
	 * the strongest opponents first. A group has a bar only once the backend gives its share, and
	 * words until then.
	 */
	let {
		highlights,
		rem
	}: {
		highlights: Highlights;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
	} = $props();
</script>

<ChartGroup
	title={GAPS_TITLE}
	state={gapsState(highlights)}
	summary={gapsSummary(highlights)}
	caption={gapsCaption(highlights.format)}
	columns={GAPS_COLUMNS}
	rows={gapRows(highlights)}
	unlock={gapsUnlock(highlights)}
>
	<ul class="grid min-w-0 grid-cols-1 gap-4">
		{#each strongestFirst(highlights) as gap (gap.name)}
			<li class="grid min-w-0 grid-cols-1 gap-1">
				<p class="text-sm font-semibold text-secondary">{gapName(gap)}</p>
				{#if hasBar(gap)}
					<TwoPartBar
						won={gap.won}
						rest={gap.lost}
						labels={[`Won ${gap.won}`, `Lost ${gap.lost}`]}
						caption="Won {gap.won}, lost {gap.lost}"
						{rem}
						testid="gap-bar"
					/>
				{:else}
					<p class="text-sm text-muted">{gapText(gap)}</p>
				{/if}
			</li>
		{/each}
	</ul>
</ChartGroup>
