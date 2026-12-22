<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { MatchFormat } from '#lib/domain/index.js';
	import { ChartGroup, RovingFocus } from '#lib/ui/chart/index.js';
	import {
		RESULTS,
		STREAKS_COLUMNS,
		STREAKS_TITLE,
		latestMatches,
		latestNote,
		markName,
		streaksCaption,
		streaksRows,
		streaksSummary,
		streaksUnlock
	} from './how-you-play-more.js';
	import ShareCardDialog from './share-card-dialog.svelte';
	import { bestRunCard } from './share-card.js';
	import type { InsightsMatch, MatchResult, Sharer, Streaks } from './types.js';

	/**
	 * "Streaks" in "How you play" (frontend#789): a mark for each of the latest matches, linked to
	 * it. Shape, fill and letter tell the results apart, never green or red. An HTML list, not an
	 * SVG, so the marks grow with the text and wrap. The table holds all they say, so no tooltip.
	 * A best run that is long enough has a card to share (frontend#805).
	 */
	let {
		part,
		matches,
		format,
		sharer
	}: {
		part: Streaks;
		/** Oldest first. */
		matches: readonly InsightsMatch[];
		format: MatchFormat;
		sharer?: Sharer;
	} = $props();

	const card = $derived(sharer ? bestRunCard(part, format) : null);
	const latest = $derived(latestMatches(matches));
	const shown = $derived(
		(['win', 'loss', 'neither'] as const).filter(
			(result) => result !== 'neither' || latest.some((match) => match.result === result)
		)
	);

	const SHAPES: Readonly<Record<MatchResult, string>> = {
		win: 'rounded-full bg-secondary text-primary',
		loss: 'border-2 border-faint text-secondary',
		neither: 'text-secondary'
	};

	const roving = new RovingFocus();
	const stops = $derived(latest.map((_, index) => index));
	const stop = $derived(roving.stop(stops));

	// Other matches: the tab stop starts on the newest again.
	$effect.pre(() => {
		void matches;
		untrack(() => roving.reset());
	});
</script>

{#snippet mark(result: MatchResult)}
	<span class={['grid size-6 shrink-0 place-items-center text-xs font-semibold', SHAPES[result]]}>
		{RESULTS[result].letter}
	</span>
{/snippet}

{#snippet share()}
	{#if card && sharer}
		<ShareCardDialog {card} name={sharer.name} testid="share-best-run" />
	{/if}
{/snippet}

<ChartGroup
	title={STREAKS_TITLE}
	state={part.state === 'ready' ? 'full' : 'sparse'}
	summary={streaksSummary(part, format)}
	caption={streaksCaption(matches, format)}
	columns={STREAKS_COLUMNS}
	rows={streaksRows(matches)}
	unlock={streaksUnlock(part, matches.length, format)}
	action={card ? share : undefined}
>
	<ol class="flex flex-wrap gap-1" aria-label="Your latest matches, oldest first">
		{#each latest as match, index (match.code)}
			<li>
				<a
					bind:this={roving.elements[index]}
					href={resolve('/matches/[code]', { code: match.code })}
					aria-label={markName(match)}
					tabindex={index === stop ? 0 : -1}
					class="block"
					data-testid="streak-mark"
					onfocus={() => roving.enter(index)}
					onblur={() => roving.leave()}
					onkeydown={(event) => roving.keydown(event, stops, index)}
				>
					{@render mark(match.result)}
				</a>
			</li>
		{/each}
	</ol>
	<!-- Hidden from screen readers: each mark's name says its result. -->
	<ul aria-hidden="true" class="flex flex-wrap gap-x-4 gap-y-1" data-testid="streak-key">
		{#each shown as result (result)}
			<li class="flex items-center gap-2 text-sm text-muted">
				{@render mark(result)}
				{RESULTS[result].word}
			</li>
		{/each}
	</ul>
	<p class="max-w-md text-sm text-muted">{latestNote(part, matches)}</p>
</ChartGroup>
