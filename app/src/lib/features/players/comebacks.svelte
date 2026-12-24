<script lang="ts">
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartGroup } from '#lib/ui/chart/index.js';
	import {
		COMEBACKS_COLUMNS,
		COMEBACKS_NOTE,
		COMEBACKS_TITLE,
		comebacksCaption,
		comebacksRows,
		comebacksSummary,
		comebacksUnlock
	} from './how-you-play.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import { comebacksCard } from './share-card.js';
	import TwoPartBar from './two-part-bar.svelte';
	import type { Comebacks, Sharer } from './types.js';

	/**
	 * "Comebacks" in "How you play" (frontend#918): the matches you won out of those where you lost
	 * game 1. A match can end with no winner, so nothing here calls the rest of them lost.
	 * With enough matches, a player who may share gets a card for them.
	 */
	let {
		part,
		format,
		rem,
		sharer
	}: {
		part: Comebacks;
		format: MatchFormat;
		/** The root font size in pixels, which the labels grow with. */
		rem: number;
		sharer?: Sharer;
	} = $props();

	const ready = $derived(part.state === 'ready');
	const summary = $derived(comebacksSummary(part));
</script>

{#snippet share()}
	{#if sharer}
		<ShareCardDialog
			card={comebacksCard(part, format)}
			name={sharer.name}
			testid="share-comebacks"
		/>
	{/if}
{/snippet}

<ChartGroup
	title={COMEBACKS_TITLE}
	state={ready ? 'full' : 'empty'}
	{summary}
	caption={comebacksCaption(format)}
	columns={COMEBACKS_COLUMNS}
	rows={comebacksRows(part)}
	unlock={comebacksUnlock(part, format)}
	note={COMEBACKS_NOTE}
	action={sharer && ready ? share : undefined}
>
	<TwoPartBar
		won={part.won}
		rest={part.matchesCount - part.won}
		labels={[`Won ${part.won}`, `${part.matchesCount} in all`]}
		caption={summary}
		{rem}
		testid="comebacks"
	/>
</ChartGroup>
