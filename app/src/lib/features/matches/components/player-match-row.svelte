<script lang="ts" module>
	import type { MatchCode } from '#lib/domain/index.js';

	/** The row's id, so the feed can move focus to the first row Show more added. */
	export function feedRowId(code: MatchCode): string {
		return `feed-${code}`;
	}
</script>

<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { sideOf, winner, type Match, type PlayerCode } from '#lib/domain/index.js';
	import {
		STATUS_LABELS,
		matchSubtitle,
		matchTag,
		ratingLine,
		sideScores,
		sentBy,
		type MatchTag
	} from '../format.js';
	import MatchExtras from './match-extras.svelte';
	import MatchTags from './match-tags.svelte';

	/**
	 * One match on a player's profile, read from that player's side, not the signed-in player's,
	 * laid out as a scoreboard with a net: the format and date with the result, then the two teams
	 * stacked (the player's own team first), each with its players (names in plain text) and its
	 * points by game, then the Event or the app that sent it, and on the player's own matches the
	 * rating line (`ratingLine`). The row is not a link, because only the match's players can open the
	 * match page. With `href`, the whole row opens it.
	 *
	 * On the player's own matches (`href`, not `organizer`) the tag is the one Matches and the match
	 * page show (`matchTag`), with none on a confirmed match that asks nothing. Everywhere else it is
	 * the match's status, with none on a confirmed match of a profile.
	 */
	let {
		match,
		player,
		href,
		ratingChange = false,
		organizer = false
	}: {
		match: Match;
		/**
		 * Makes the whole row a link to the match page. Only for the signed-in player's own matches,
		 * where the match page is theirs to act on.
		 */
		href?: string;
		/**
		 * Show what the match did to the player's rating. Only for the signed-in player's own
		 * matches: it is never shown on someone else's profile.
		 */
		ratingChange?: boolean;
		/**
		 * The row is on the list of the match's Event, for its organizer: it always shows the match's
		 * own status, and leaves the Event's name out. Pass `player` null, so it names no winner.
		 */
		organizer?: boolean;
		/** The profile's player. Null leaves the result out and lists team A first. */
		player: PlayerCode | null;
	} = $props();

	const side = $derived(player ? sideOf(match, player) : null);
	const won = $derived(winner(match));
	const result = $derived(side === null || won === null ? null : won === side ? 'Won' : 'Lost');
	// The player's own team first. With no player, or one in neither team, team A.
	const teams = $derived(
		(side === 'b' ? (['b', 'a'] as const) : (['a', 'b'] as const)).map((one) => ({
			side: one,
			players: (one === 'a' ? match.teamA : match.teamB).players,
			scores: sideScores(match, one),
			// Bold or muted only when the row says Won or Lost, so weight is never the only cue.
			won: result === null ? null : won === one
		}))
	);
	const tag = $derived.by((): MatchTag | null => {
		if (href !== undefined && !organizer) {
			// From the backend's `viewerState`, never worked out here.
			const own = matchTag(match);
			return own.tone === 'confirmed' ? null : own;
		}
		// On a profile, only the player themselves is sent matches that are not confirmed.
		if (!organizer && match.status === 'confirmed') return null;
		return { label: STATUS_LABELS[match.status], tone: match.status };
	});
	// Between two names, hidden, so a screen reader hears "Tamsin Vale and Oren Quill". A variable,
	// because Svelte trims a space at the edge of a tag.
	const AND = ' and ';
</script>

{#snippet teamBlock(team: (typeof teams)[number])}
	<div
		class={[
			// Large text on a phone leaves no room for names beside the scores: they go under the
			// names, their columns still on the right (frontend#862).
			'flex items-start justify-between gap-4 @max-3xs:flex-wrap @max-3xs:gap-y-1',
			team.won === true && 'font-semibold text-secondary',
			team.won === false && 'text-muted',
			team.won === null && 'text-secondary'
		]}
		data-testid="feed-team"
		data-won={team.won === null ? undefined : String(team.won)}
	>
		<p class="grid min-w-0 @max-3xs:basis-full" data-testid="feed-names">
			{#each team.players as one, index (index)}
				{#if index > 0}<span class="sr-only">{AND}</span>{/if}
				<span class="wrap-anywhere">{one.displayName}</span>
			{/each}
		</p>
		<p
			class={[
				'flex flex-none gap-2 tabular-nums @max-3xs:ml-auto @max-3xs:max-w-full @max-3xs:flex-wrap @max-3xs:justify-end',
				match.status === 'voided' && 'line-through decoration-faint'
			]}
			data-testid="feed-scores"
		>
			<!-- A screen reader hears the scores once, as "11, 9, 11": a cell is a block, so a hidden
			     comma between cells would read "11 , 9". -->
			<span class="sr-only">{team.scores.map((score) => score.points).join(', ')}</span>
			{#each team.scores as score, index (index)}
				<span class="w-6 text-right" aria-hidden="true">{score.points}</span>
			{/each}
		</p>
	</div>
{/snippet}

{#snippet body()}
	<div
		class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm"
		data-testid="feed-top"
	>
		<p class="text-muted">{matchSubtitle(match)}</p>
		{#if result}
			<span
				class={result === 'Won' ? 'font-semibold text-secondary' : 'text-muted'}
				data-testid="feed-result"
			>
				{result}
			</span>
		{/if}
	</div>
	<div class="grid gap-2">
		{@render teamBlock(teams[0])}
		<div class="border-t border-dashed border-line" aria-hidden="true" data-testid="feed-net"></div>
		{@render teamBlock(teams[1])}
	</div>
	<MatchExtras
		event={organizer ? null : (match.event?.name ?? null)}
		app={organizer ? null : sentBy(match)?.line}
		rating={ratingChange ? ratingLine(match) : null}
		testid="feed"
	/>
	{#if tag}
		<MatchTags tags={[tag]} />
	{/if}
{/snippet}

{#if href}
	<!-- Your own matches: the whole row opens the match, like a row on Matches. -->
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the parent passes `href` already resolved -->
	<a
		{href}
		id={feedRowId(match.code)}
		class="group -mx-2 flex items-center gap-2 rounded-lg px-2 py-4 hover:bg-surface active:bg-surface"
		data-testid="feed-row"
		data-status={match.status}
	>
		<div class="@container grid min-w-0 flex-1 gap-2">
			{@render body()}
		</div>
		<ChevronRight
			class="size-4 flex-none text-faint group-hover:text-secondary motion-safe:transition motion-safe:group-hover:translate-x-0.5"
			aria-hidden="true"
		/>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else}
	<article
		id={feedRowId(match.code)}
		tabindex="-1"
		class="@container grid gap-2 py-4 outline-none focus-visible:focus-ring"
		data-testid="feed-row"
		data-status={match.status}
	>
		{@render body()}
	</article>
{/if}
