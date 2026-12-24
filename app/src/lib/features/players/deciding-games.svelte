<script lang="ts">
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import {
		DECIDING_GAMES_COLUMNS,
		DECIDING_GAMES_NOTE,
		DECIDING_GAMES_TITLE,
		decidingGamesCaption,
		decidingGamesRows,
		decidingGamesSummary,
		decidingGamesUnlock
	} from './how-you-play.js';
	import TwoPartBar from './two-part-bar.svelte';
	import type { WonAndLost } from './types.js';

	/**
	 * "Deciding games" in "How you play" (frontend#918): the last games of the matches that were
	 * level before it, won and lost.
	 */
	let {
		part,
		format,
		rem
	}: {
		part: WonAndLost;
		format: MatchFormat;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
	} = $props();

	const summary = $derived(decidingGamesSummary(part));
</script>

<ChartGroup
	title={DECIDING_GAMES_TITLE}
	state={part.state === 'ready' ? 'full' : 'empty'}
	{summary}
	caption={decidingGamesCaption(format)}
	columns={DECIDING_GAMES_COLUMNS}
	rows={decidingGamesRows(part)}
	unlock={decidingGamesUnlock(part, format)}
	note={DECIDING_GAMES_NOTE}
>
	<TwoPartBar
		won={part.won}
		rest={part.lost}
		labels={[`Won ${part.won}`, `Lost ${part.lost}`]}
		caption={summary}
		{rem}
		testid="deciding-games"
	/>
</ChartGroup>
