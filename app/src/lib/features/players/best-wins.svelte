<script lang="ts">
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import HighlightRow from './highlight-row.svelte';
	import {
		BEST_WINS_TITLE,
		bestWinRow,
		bestWinsNote,
		bestWinsSummary,
		bestWinsUnlock
	} from './highlights.js';
	import type { BestWins } from './types.js';

	/** "Best wins" in "Highlights" (frontend#799): every win sent, in its order. */
	let { part, format }: { part: BestWins; format: MatchFormat } = $props();
</script>

<ChartGroup
	title={BEST_WINS_TITLE}
	state={part.state === 'ready' ? 'full' : 'empty'}
	summary={bestWinsSummary(format)}
	unlock={bestWinsUnlock(part, format)}
	note={bestWinsNote(format)}
>
	<ul class="divide-y divide-line">
		{#each part.matches as match (match.code)}
			<HighlightRow {match} text={bestWinRow(match, format)} />
		{/each}
	</ul>
</ChartGroup>
