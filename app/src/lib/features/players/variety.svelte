<script lang="ts">
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import {
		VARIETY_TITLE,
		varietyFigures,
		varietyNote,
		varietyUnlock
	} from './how-you-play-more.js';
	import type { Variety } from './types.js';

	/**
	 * "Variety of play" in "How you play" (frontend#789): how many different partners and opponents,
	 * as Stats draws its figures. Two numbers are no chart, so it has no summary and no table.
	 */
	let { part }: { part: Variety } = $props();
</script>

<ChartGroup
	title={VARIETY_TITLE}
	state={part.state === 'ready' ? 'full' : 'empty'}
	unlock={varietyUnlock(part)}
	note={varietyNote(part)}
>
	<dl class="flex flex-wrap gap-x-8 gap-y-4">
		{#each varietyFigures(part) as [term, value] (term)}
			<div class="grid content-start gap-1">
				<dt class="text-sm text-muted">{term}</dt>
				<dd class="text-xl font-semibold text-secondary tabular-nums">{value}</dd>
			</div>
		{/each}
	</dl>
</ChartGroup>
