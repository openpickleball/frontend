<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Match, PlayerCode } from '#lib/domain/index.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { HoldState } from '../cache.svelte.js';
	import {
		matchSubtitle,
		matchTag,
		ratingLine,
		resultWord,
		rowLabel,
		rowPlayers,
		scoreLine,
		sentBy,
		viewpoint
	} from '../format.js';
	import MatchExtras from './match-extras.svelte';
	import MatchTags from './match-tags.svelte';

	/**
	 * One match in a list, the same on Home's Needs you and on Matches: who played, the format and
	 * date, the score and the result, then the Event or the app that sent it, the rating line and
	 * the tags. The whole row opens the match page, where Confirm, Dispute and Vouch are.
	 */
	let {
		match,
		you,
		hold
	}: {
		match: Match;
		/** The signed-in player's code. The row reads the match from their team's side. */
		you: PlayerCode;
		/** The match's hold, for a member who did not play: the match itself doesn't say it is held. */
		hold?: HoldState;
	} = $props();

	// One tag, from the backend's `viewer_state`, or from the hold for a member who did not play.
	const tags = $derived([matchTag(match, hold)]);
	const result = $derived(resultWord(match));
</script>

<a
	href={resolve('/matches/[code]', { code: match.code })}
	class="group -mx-2 flex items-center gap-2 rounded-lg px-2 py-4 hover:bg-surface active:bg-surface"
	data-testid="match-row"
	data-status={match.status}
>
	<!-- The link's name is this sentence. The drawn row below repeats it for the eye. -->
	<span class="sr-only">{rowLabel(match, you, hold)}</span>
	<div class="@container min-w-0 flex-1" aria-hidden="true">
		<!-- With large text on a phone the score goes under the players (frontend#862). -->
		<div class="flex items-start justify-between gap-4 @max-3xs:flex-wrap @max-3xs:gap-y-1">
			<div class="min-w-0 @max-3xs:basis-full">
				<p class="font-semibold text-secondary" data-testid="row-players">
					{rowPlayers(match, you)}
				</p>
				<p class="mt-1 text-sm text-muted">{matchSubtitle(match)}</p>
			</div>
			<div class="flex-none text-right @max-3xs:min-w-0 @max-3xs:flex-initial @max-3xs:text-left">
				<p
					class={[
						'text-secondary tabular-nums',
						match.status === 'voided' && 'line-through decoration-faint'
					]}
					data-testid="row-score"
				>
					<!-- A line breaks between games, never inside one. -->
					{#each scoreLine(match, viewpoint(match)).split(', ') as game, index (index)}{index > 0
							? ', '
							: ''}<span class="whitespace-nowrap">{game}</span>{/each}
				</p>
				{#if result}
					<p
						class={[
							'mt-1 text-sm',
							result === 'Won' ? 'font-semibold text-secondary' : 'text-muted'
						]}
						data-testid="row-result"
					>
						{result}
					</p>
				{/if}
			</div>
		</div>
		<div class="mt-1">
			<MatchExtras
				event={match.event?.name ?? null}
				app={sentBy(match)?.line}
				rating={ratingLine(match)}
				testid="row"
			/>
		</div>
		<MatchTags {tags} class="mt-2" />
	</div>
	<!-- Shows the row opens. Hidden from screen readers: the link's name already says it. -->
	<ChevronRight
		class="size-4 flex-none text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
		aria-hidden="true"
		data-testid="row-chevron"
	/>
</a>
