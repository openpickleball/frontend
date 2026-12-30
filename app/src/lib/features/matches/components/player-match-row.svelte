<script lang="ts" module>
	import type { MatchCode } from '#lib/domain/index.js';

	/** The row's id, so the feed can move focus to the first row Show more added. */
	export function feedRowId(code: MatchCode): string {
		return `feed-${code}`;
	}
</script>

<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { sideOf, type Match, type PlayerCode } from '#lib/domain/index.js';
	import { STATUS_LABELS, matchTag, ratingLine, sentBy, type MatchTag } from '../format.js';
	import MatchExtras from './match-extras.svelte';
	import MatchTags from './match-tags.svelte';
	import RowScoreboard from './row-scoreboard.svelte';

	/**
	 * One match on a player's profile, read from that player's side, not the signed-in player's,
	 * laid out as a scoreboard with a net (`RowScoreboard`), the player's own team first, then the Event or the app that sent it, and what the match did to that
	 * player's rating (`ratingLine`), except in an organizer's row. The row is not a link, because only
	 * the match's players can open the match page. With `href`, the whole row opens it.
	 *
	 * On the player's own matches (`href`, not `organizer`) the tag is the one Matches and the match
	 * page show (`matchTag`), with none on a confirmed match that asks nothing. Everywhere else it is
	 * the match's status, with none on a confirmed match of a profile.
	 */
	let {
		match,
		player,
		href,
		organizer = false
	}: {
		match: Match;
		/**
		 * Makes the whole row a link to the match page. Only for the signed-in player's own matches,
		 * where the match page is theirs to act on.
		 */
		href?: string;
		/**
		 * The row is on the list of the match's Event, for its organizer: it always shows the match's
		 * own status, and leaves the Event's name out. Pass `player` null, so it names no winner.
		 */
		organizer?: boolean;
		/** The profile's player. Null leaves the result out and lists team A first. */
		player: PlayerCode | null;
	} = $props();

	const side = $derived(player ? sideOf(match, player) : null);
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
</script>

{#snippet body()}
	<RowScoreboard {match} {player} voided={match.status === 'voided'} />
	<MatchExtras
		event={organizer ? null : (match.event?.name ?? null)}
		app={organizer ? null : sentBy(match)?.line}
		rating={organizer ? null : ratingLine(match, side)}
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
