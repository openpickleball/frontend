<script lang="ts" module>
	import type { MatchCode } from '#lib/domain/index.js';

	/** The row's id, so the feed can move focus to the first row Show more added. */
	export function feedRowId(code: MatchCode): string {
		return `feed-${code}`;
	}
</script>

<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import {
		otherSide,
		sideOf,
		winner,
		type Match,
		type Player,
		type PlayerCode
	} from '#lib/domain/index.js';
	import { STATUS_LABELS, matchSubtitle, rowPlayers, scoreLine, sentBy } from '../format.js';
	import MatchExtras from './match-extras.svelte';
	import MatchTags from './match-tags.svelte';

	/**
	 * One match on a player's profile, read from that player's side, not the signed-in player's:
	 * who played with and against them (names in plain text), the score, the format and date with
	 * the result, the Event or the app that sent it, and on the player's own matches the change to
	 * their rating. The row is not a link, because only the match's players can open the match page.
	 * With `href`, the whole row opens it.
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
		 * Show the match's change to the player's rating. Only for the signed-in player's own
		 * matches: it is never shown on someone else's profile.
		 */
		ratingChange?: boolean;
		/**
		 * The row is on the list of the match's Event, for its organizer: it always shows the match's
		 * own status, and leaves the Event's name out. Pass `player` null, so it names no winner.
		 */
		organizer?: boolean;
		/** The profile's player. Null leaves the result and points out and lists both teams. */
		player: PlayerCode | null;
	} = $props();

	const side = $derived(player ? sideOf(match, player) : null);
	const won = $derived(winner(match));
	const result = $derived(side === null || won === null ? null : won === side ? 'Won' : 'Lost');
	const mine = $derived(side === null ? [] : (side === 'a' ? match.teamA : match.teamB).players);
	const partners = $derived(mine.filter((p) => p.code !== player));
	const opponents = $derived(
		side === null ? [] : (otherSide(side) === 'a' ? match.teamA : match.teamB).players
	);
	// Between two names. A variable, because Svelte trims a space at the edge of a tag.
	const AND = ' & ';
</script>

{#snippet names(players: readonly Player[])}
	{#each players as one, index (index)}
		{#if index > 0}{AND}{/if}
		<span class="wrap-anywhere">{one.displayName}</span>
	{/each}
{/snippet}

{#snippet body()}
	<div class="flex items-baseline justify-between gap-4">
		<p class="min-w-0 font-semibold text-secondary" data-testid="feed-players">
			{#if side === null}
				<span class="wrap-anywhere">{rowPlayers({ ...match, viewerSide: null }, null)}</span>
			{:else if partners.length > 0}
				With {@render names(partners)} vs {@render names(opponents)}
			{:else}
				Vs {@render names(opponents)}
			{/if}
		</p>
		<p
			class={[
				'flex-none text-secondary tabular-nums',
				match.status === 'voided' && 'line-through decoration-faint'
			]}
			data-testid="feed-score"
		>
			{scoreLine(match, side ?? 'a')}
		</p>
	</div>
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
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
	<MatchExtras
		event={organizer ? null : (match.event?.name ?? null)}
		app={organizer ? null : sentBy(match)?.line}
		delta={ratingChange ? match.ratingChange?.delta : null}
		testid="feed"
	/>
	{#if organizer || match.status !== 'confirmed'}
		<!-- On a profile, only the player themselves is sent matches that are not confirmed. -->
		<MatchTags tags={[{ label: STATUS_LABELS[match.status], tone: match.status }]} class="mt-1" />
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
		<div class="grid min-w-0 flex-1 gap-1">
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
		class="grid gap-1 py-4 outline-none focus-visible:focus-ring"
		data-testid="feed-row"
		data-status={match.status}
	>
		{@render body()}
	</article>
{/if}
