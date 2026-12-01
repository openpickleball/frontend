<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { Match } from '#lib/domain/index.js';
	import {
		CHANGE_KINDS,
		FORMAT_LABELS,
		RatingHistory,
		formatDelta,
		formatRating,
		formatRecordedAt,
		formatReliability,
		type HistoryPage,
		type RatingChange
	} from '#lib/features/players/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { formatDate, scoreLine, viewpoint } from '../format.js';
	import { MovedMatches } from '../moved-matches.svelte.js';

	/**
	 * "What moved it" on the Rating history page: one format's changes, five a page, where each
	 * change one match caused is one link to that match, with the format, the day it was played,
	 * the score from the player's side, the change as sent and the rating after it with its
	 * reliability. It reads each listed match with `getMatch`. While one loads, or if it fails or
	 * 404s, the row shows the day the change was recorded instead, and still links. A recount or a
	 * removal is no one match, so it stays a plain row that says why.
	 */
	let {
		history,
		onpage,
		empty,
		reads = new MovedMatches()
	}: {
		/** The page to show. The parent owns it and loads it. */
		history: HistoryPage;
		/** Load the page at this offset. */
		onpage: (offset: number) => void;
		/** What to say when there is no change, such as "Nothing has changed your Singles rating yet." */
		empty?: string;
		/** The matches behind the page. For tests: the page reads the real ones. */
		reads?: MovedMatches;
	} = $props();

	// Each new page reads its own matches, and drops what the page before still waited for.
	$effect(() => {
		const codes = history.items.flatMap((change) =>
			change.kind === 'live_update' && change.match ? [change.match] : []
		);
		untrack(() => void reads.load(codes));
	});
	onDestroy(() => reads.cancel());

	/** The link's name: one sentence per row, as the row shows it. */
	function label(change: RatingChange, match: Match | null): string {
		const when = match
			? `played ${formatDate(match.playedOn)}, ${scoreLine(match, viewpoint(match))}`
			: `after a match on ${formatRecordedAt(change.recordedAt)}`;
		const after = `rating after ${formatRating(change.value)}, reliability ${formatReliability(change.reliability)}`;
		const parts = [
			`${FORMAT_LABELS[change.format]}, ${when}.`,
			change.delta === null
				? `${after.charAt(0).toUpperCase()}${after.slice(1)}.`
				: `Change ${formatDelta(change.delta)}, ${after}.`
		];
		if (change.importedReliability !== null) {
			parts.push(
				`Reliability from an external rating ${formatReliability(change.importedReliability)}.`
			);
		}
		if (change.demonstration) parts.push('Demonstration.');
		return parts.join(' ');
	}
</script>

{#snippet row(change: RatingChange, plain: Snippet)}
	{#if change.kind === 'live_update' && change.match}
		{@const read = reads.get(change.match)}
		{@const match = read.status === 'ready' ? read.match : null}
		<a
			href={resolve('/matches/[code]', { code: change.match })}
			class="-mx-2 flex items-center gap-2 rounded-lg px-2 py-4 hover:bg-surface active:bg-surface"
			data-testid="moved-row"
		>
			<!-- The link's name is this sentence. The drawn row below repeats it for the eye. -->
			<span class="sr-only">{label(change, match)}</span>
			<span class="grid min-w-0 flex-1 gap-1" aria-hidden="true">
				<span class="flex items-baseline justify-between gap-4">
					<span class="flex flex-wrap items-center gap-3">
						<span class="font-medium text-secondary">{FORMAT_LABELS[change.format]}</span>
						{#if change.demonstration}
							<Badge variant="outline">Demonstration</Badge>
						{/if}
					</span>
					{#if change.delta !== null}
						<span class="font-semibold text-secondary tabular-nums">
							{formatDelta(change.delta)}
						</span>
					{/if}
				</span>
				<span
					class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted"
				>
					{#if match}
						<span>Played <time datetime={match.playedOn}>{formatDate(match.playedOn)}</time></span>
						<span class="text-secondary tabular-nums">{scoreLine(match, viewpoint(match))}</span>
					{:else}
						<span>
							<span class="font-medium text-secondary">{CHANGE_KINDS.live_update.title}</span>,
							<time datetime={change.recordedAt}>{formatRecordedAt(change.recordedAt)}</time>
						</span>
					{/if}
				</span>
				<span class="text-sm text-muted">
					Rating after: <span class="tabular-nums">{formatRating(change.value)}</span>
					<span aria-hidden="true">·</span>
					Reliability: {formatReliability(change.reliability)}
				</span>
				{#if change.importedReliability !== null}
					<span class="text-sm text-muted">
						Reliability from an external rating: {formatReliability(change.importedReliability)}
					</span>
				{/if}
			</span>
			<!-- Shows the row opens. Hidden from screen readers: the link's name already says it. -->
			<ChevronRight class="size-4 flex-none text-muted" aria-hidden="true" />
		</a>
	{:else}
		{@render plain()}
	{/if}
{/snippet}

<RatingHistory {history} {onpage} {empty} {row} />
