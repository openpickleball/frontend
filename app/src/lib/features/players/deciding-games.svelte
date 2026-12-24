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
	import ShareCardDialog from './share-card-dialog.svelte';
	import { decidingGamesCard } from './share-card.js';
	import TwoPartBar from './two-part-bar.svelte';
	import type { Sharer, WonAndLost } from './types.js';

	/**
	 * "Deciding games" in "How you play" (frontend#918): the last games, won and lost, of the
	 * matches that were level before them. With enough games, a player who may share gets a card for
	 * them.
	 */
	let {
		part,
		format,
		rem,
		sharer
	}: {
		part: WonAndLost;
		format: MatchFormat;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
		sharer?: Sharer;
	} = $props();

	const ready = $derived(part.state === 'ready');
	const summary = $derived(decidingGamesSummary(part));
</script>

{#snippet share()}
	{#if sharer}
		<ShareCardDialog
			card={decidingGamesCard(part, format)}
			name={sharer.name}
			testid="share-deciding-games"
		/>
	{/if}
{/snippet}

<ChartGroup
	title={DECIDING_GAMES_TITLE}
	state={ready ? 'full' : 'empty'}
	{summary}
	caption={decidingGamesCaption(format)}
	columns={DECIDING_GAMES_COLUMNS}
	rows={decidingGamesRows(part)}
	unlock={decidingGamesUnlock(part, format)}
	note={DECIDING_GAMES_NOTE}
	action={sharer && ready ? share : undefined}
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
