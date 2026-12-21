<script lang="ts">
	import type { Match, PlayerCode } from '#lib/domain/index.js';
	import { SimpleNotice } from '#lib/ui/simple/index.js';
	import { matchWords, type OwnGame } from '../simple-check.js';

	let {
		match,
		own,
		games
	}: {
		match: Match;
		/** The signed-in player, who reads as "You". */
		own: PlayerCode;
		/**
		 * Corrected games from the player's side, in place of the match's own. The source line is left
		 * out then: only a match its players reported can be corrected, and it has none.
		 */
		games?: OwnGame[];
	} = $props();

	const words = $derived(matchWords(match, own, games));
</script>

<!-- The match in words, for Simple view (frontend#760): when and where, who, every game, who won. -->
<SimpleNotice>
	<p class="text-muted">{words.heading}</p>
	{#if words.source && !games}<p class="text-muted">{words.source}</p>{/if}
	{#each words.teams as team (team.label)}
		<p><span class="font-semibold">{team.label}:</span> <span>{team.names}</span></p>
	{/each}
	<ul class="grid gap-1">
		{#each words.games as game (game)}<li>{game}</li>{/each}
	</ul>
	<p class="font-semibold">{words.result}</p>
</SimpleNotice>
