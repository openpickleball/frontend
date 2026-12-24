<script lang="ts">
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import {
		CLOSE_GAMES_COLUMNS,
		CLOSE_GAMES_NOTE,
		CLOSE_GAMES_TITLE,
		closeGamesCaption,
		closeGamesRows,
		closeGamesSummary,
		closeGamesUnlock
	} from './how-you-play.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import { closeGamesCard } from './share-card.js';
	import TwoPartBar from './two-part-bar.svelte';
	import type { Sharer, WonAndLost } from './types.js';

	/**
	 * "Close games" in "How you play" (frontend#788): the ones you won and lost, in one bar. With
	 * enough games, a player who may share gets a card for them (frontend#805).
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
	const summary = $derived(closeGamesSummary(part));
</script>

{#snippet share()}
	{#if sharer}
		<ShareCardDialog
			card={closeGamesCard(part, format)}
			name={sharer.name}
			testid="share-close-games"
		/>
	{/if}
{/snippet}

<ChartGroup
	title={CLOSE_GAMES_TITLE}
	state={ready ? 'full' : 'empty'}
	{summary}
	caption={closeGamesCaption(format)}
	columns={CLOSE_GAMES_COLUMNS}
	rows={closeGamesRows(part)}
	unlock={closeGamesUnlock(part, format)}
	note={CLOSE_GAMES_NOTE}
	action={sharer && ready ? share : undefined}
>
	<TwoPartBar
		won={part.won}
		rest={part.lost}
		labels={[`Won ${part.won}`, `Lost ${part.lost}`]}
		caption={summary}
		{rem}
		testid="close-games"
	/>
</ChartGroup>
