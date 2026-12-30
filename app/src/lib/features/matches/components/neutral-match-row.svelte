<script lang="ts">
	import type { RowMatch } from '../format.js';
	import MatchExtras from './match-extras.svelte';
	import { feedRowId } from './player-match-row.svelte';
	import RowScoreboard from './row-scoreboard.svelte';

	/**
	 * A match in a list that is about no player, such as a club's. It lists team A first and names no
	 * winner, by a word or by weight. It has no status and no rating line, because the match says
	 * nothing about the viewer, and it is no link, because only a match's players can open its page.
	 */
	let { match }: { match: RowMatch } = $props();
</script>

<article
	id={feedRowId(match.code)}
	tabindex="-1"
	class="@container grid gap-2 py-4 outline-none focus-visible:focus-ring"
	data-testid="feed-row"
>
	<RowScoreboard {match} />
	<MatchExtras event={match.eventName} testid="feed" />
</article>
