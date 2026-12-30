<script lang="ts">
	import { sideOf, winner, type Match, type PlayerCode } from '#lib/domain/index.js';
	import { matchSubtitle, sideScores } from '../format.js';

	/**
	 * A match in a row, as a scoreboard with a net: the format and date with the result, then the two
	 * teams stacked, each with its players (names in plain text) and its points by game. The parts of
	 * `PlayerMatchRow` and `NeutralMatchRow` that are the same.
	 */
	let {
		match,
		player = null,
		voided = false
	}: {
		match: Pick<Match, 'format' | 'playedOn' | 'bestOf' | 'teamA' | 'teamB' | 'games'>;
		/**
		 * The player the row is about, whose team comes first. Null, or a player in neither team, leaves
		 * the result out and lists team A first.
		 */
		player?: PlayerCode | null;
		/** Strikes the scores through. */
		voided?: boolean;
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
				voided && 'line-through decoration-faint'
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
