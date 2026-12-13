<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES, winner, type Match, type PlayerCode } from '#lib/domain/index.js';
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
</script>

<Section title="Score">
	<!-- One board, read once. It is a table by role, so a screen reader hears each team's names (the
	     links to their profiles), the "Won" tag and the points by game. The page title says only
	     the format and date, and the winner's row says who won. -->
	<div role="table" aria-label="Score by game">
		<div
			role="row"
			class="grid items-center gap-x-1.5 pb-2 text-right text-sm text-muted"
			style:grid-template-columns={columns}
		>
			<span role="columnheader" class="text-left">Team</span>
			{#each match.games as game (game.number)}
				<span role="columnheader" aria-label="Game {game.number}">
					<span aria-hidden="true">G{game.number}</span>
				</span>
			{/each}
		</div>
		{#each teams as row (row.side)}
			<div
				role="row"
				class="grid items-start gap-x-1.5 border-t border-line py-5"
				style:grid-template-columns={columns}
				data-testid="scoreboard-team"
			>
				<div role="rowheader" class="grid min-w-0 gap-1.5">
					{#each row.team.players as player, index (index)}
						<!-- Names only: player codes don't help on a match you played. A private player
						     has no code, so no link. -->
						<span class="text-lg wrap-anywhere {row.won ? 'font-semibold' : ''}">
							{#if player.code}
								<Button
									href={resolve(ROUTES.player, { code: player.code })}
									variant="link"
									size="inline"
									class="text-lg wrap-anywhere {row.won ? 'font-semibold' : ''}"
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
					<span
						role="cell"
						class="text-right text-2xl tabular-nums {score.won
							? 'font-semibold text-secondary'
							: 'text-muted'}"
					>
						{score.points}
					</span>
				{/each}
			</div>
		{/each}
	</div>
</Section>
