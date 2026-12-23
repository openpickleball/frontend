<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES, winner, type Match, type PlayerCode } from '#lib/domain/index.js';
	import { hintPlayerName } from '#lib/features/players/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { sideScores, viewpoint, wonTag } from '../format.js';

	let {
		match,
		you
	}: {
		match: Match;
		/** The signed-in player, to mark their name. Left out for an organizer's page. */
		you?: PlayerCode;
	} = $props();

	const first = $derived(viewpoint(match));
	const teams = $derived(
		(first === 'a' ? (['a', 'b'] as const) : (['b', 'a'] as const)).map((side) => {
			const team = side === 'a' ? match.teamA : match.teamB;
			return {
				side,
				team,
				scores: sideScores(match, side),
				won: winner(match) === side
			};
		})
	);
	const columns = $derived(`1fr repeat(${match.games.length}, 40px)`);
	// In a narrow board, as with large text on a phone, each team's points go under its names, in
	// columns that grow with the text and share the width (frontend#862).
	const narrowColumns = $derived(`minmax(0, 1fr) repeat(${match.games.length}, minmax(0, 2.5rem))`);
</script>

<Section title="Score">
	<!-- One board, read once. It is a table by role, so a screen reader hears each team's names (the
	     links to their profiles), the "Won" tag and the points by game. The page title says only
	     the format and date, and the winner's row says who won. -->
	<div role="table" aria-label="Score by game" class="@container">
		<div
			role="row"
			class="grid grid-cols-(--columns) items-center gap-x-1.5 pb-2 text-right text-sm text-muted @max-3xs:grid-cols-(--narrow-columns) @max-3xs:gap-x-1"
			style:--columns={columns}
			style:--narrow-columns={narrowColumns}
		>
			<span role="columnheader" class="text-left @max-3xs:col-span-full">Team</span>
			{#each match.games as game, index (game.number)}
				<span
					role="columnheader"
					aria-label="Game {game.number}"
					class={[index === 0 && '@max-3xs:col-start-2']}
				>
					<span aria-hidden="true">G{game.number}</span>
				</span>
			{/each}
		</div>
		{#each teams as row (row.side)}
			<div
				role="row"
				class="grid grid-cols-(--columns) items-start gap-x-1.5 border-t border-line py-5 @max-3xs:grid-cols-(--narrow-columns) @max-3xs:gap-x-1 @max-3xs:gap-y-2"
				style:--columns={columns}
				style:--narrow-columns={narrowColumns}
				data-testid="scoreboard-team"
			>
				<div role="rowheader" class="grid min-w-0 gap-1.5 @max-3xs:col-span-full">
					{#each row.team.players as player, index (index)}
						<!-- Names only: player codes don't help on a match you played. A hidden player
						     has no code, so no link. -->
						<span class="text-lg wrap-anywhere {row.won ? 'font-semibold' : ''}">
							{#if player.code}
								<Button
									href={resolve(ROUTES.player, { code: player.code })}
									variant="link"
									size="inline"
									class="text-lg wrap-anywhere {row.won ? 'font-semibold' : ''}"
									onclick={() => hintPlayerName(player.code!, player.displayName)}
								>
									{player.displayName}
								</Button>{you && player.code === you ? ' (you)' : ''}
							{:else}
								{player.displayName}
							{/if}
						</span>
					{/each}
					{#if row.won}
						<span class="mt-0.5 text-sm font-semibold text-secondary">
							{wonTag(match, row.side)}
						</span>
					{/if}
				</div>
				{#each row.scores as score, index (index)}
					<!-- Four or five games leave a narrow board too little for the larger digits. -->
					<span
						role="cell"
						class={[
							'text-right text-2xl tabular-nums',
							score.won ? 'font-semibold text-secondary' : 'text-muted',
							index === 0 && '@max-3xs:col-start-2',
							match.games.length > 3 && '@max-3xs:text-lg'
						]}
					>
						{score.points}
					</span>
				{/each}
			</div>
		{/each}
	</div>
</Section>
