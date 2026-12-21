<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { deltaClass } from '#lib/features/players/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { ratingChangeLabel } from '../format.js';

	/**
	 * A match page's "Your rating": the change the match made to the signed-in player's own rating,
	 * as the backend sent it (hard rule 2), colored by its sign as in the match rows. Draws nothing
	 * when the match has no change or the response did not carry one. The Demonstration label shows
	 * only when the backend says the change is a demonstration one.
	 */
	let { match }: { match: Match } = $props();

	const change = $derived(match.ratingChange ?? null);
</script>

{#if change}
	<Section title="Your rating">
		{#snippet tag()}
			{#if change.demonstration}<DemonstrationBadge />{/if}
		{/snippet}
		<p class={['tabular-nums', deltaClass(change.delta)]} data-testid="match-rating">
			{ratingChangeLabel(change.delta)}
		</p>
	</Section>
{/if}
