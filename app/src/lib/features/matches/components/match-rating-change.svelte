<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { deltaClass } from '#lib/features/players/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { ratingLine } from '../format.js';

	/**
	 * A match page's "Your rating": what the match did to the signed-in player's own rating, as the
	 * backend sent it (`ratingLine`, hard rule 2), colored by its sign as in the match rows. Draws
	 * nothing for a viewer who did not play in the match, or when the response did not carry a
	 * confirmed match's change. The Demonstration label shows only when the backend says the change
	 * is a demonstration one.
	 */
	let { match }: { match: Match } = $props();

	const line = $derived(ratingLine(match));
</script>

{#if line}
	<Section title="Your rating">
		{#snippet tag()}
			{#if match.ratingChange?.demonstration}<DemonstrationBadge yours />{/if}
		{/snippet}
		<p class={['tabular-nums', deltaClass(line.delta)]} data-testid="match-rating">
			{line.text}
		</p>
	</Section>
{/if}
