<script lang="ts">
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartBar, ChartFrame, ChartGroup, ChartXLabels } from '#lib/ui/chart/index.js';
	import {
		CLOSE_GAMES_COLUMNS,
		CLOSE_GAMES_NOTE,
		CLOSE_GAMES_TITLE,
		closeGamesCaption,
		closeGamesRows,
		closeGamesSummary,
		closeGamesUnlock
	} from './how-you-play.js';
	import type { WonAndLost } from './types.js';

	/**
	 * "Close games" in "How you play" (frontend#788): one bar in two parts, Won from the left and
	 * Lost to the right, each named under its end. Place and words tell them apart, never color.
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

	const BAR = 16;
	// The page shows between the two parts.
	const GAP = 2;
	let width = $state(0);

	const ready = $derived(part.state === 'ready');
	const summary = $derived(closeGamesSummary(part));
	const gap = $derived(part.won > 0 && part.lost > 0 ? GAP : 0);
	const won = $derived(((width - gap) * part.won) / (part.won + part.lost));
	// The bar, a gap, a line of text, and the room `ChartXLabels` keeps under it.
	const height = $derived(BAR + 8 + rem * 0.75 + 8);
</script>

<ChartGroup
	title={CLOSE_GAMES_TITLE}
	state={ready ? 'full' : 'empty'}
	{summary}
	caption={closeGamesCaption(format)}
	columns={CLOSE_GAMES_COLUMNS}
	rows={closeGamesRows(part)}
	unlock={closeGamesUnlock(part, format)}
	note={CLOSE_GAMES_NOTE}
>
	<ChartFrame
		caption={summary}
		{height}
		pad={{ top: 0, right: 0, bottom: height - BAR, left: 0 }}
		bind:width
		data-testid="close-games"
	>
		{#snippet children(plot)}
			<ChartBar x={0} y={0} width={won} height={BAR} />
			<ChartBar x={won + gap} y={0} width={width - gap - won} height={BAR} tone="subtle" />
			<ChartXLabels
				{plot}
				labels={[
					{ x: plot.left, text: `Won ${part.won}`, anchor: 'start' },
					{ x: plot.right, text: `Lost ${part.lost}`, anchor: 'end' }
				]}
			/>
		{/snippet}
	</ChartFrame>
</ChartGroup>
