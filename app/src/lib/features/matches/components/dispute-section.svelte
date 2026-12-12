<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { MatchAction } from '../cache.svelte.js';
	import { disputeLabel, disputeSectionText } from '../status.js';

	let {
		match,
		busy = null,
		error = null,
		ondispute
	}: {
		/** A confirmed match the player may dispute (`canDisputeConfirmed`). */
		match: Match;
		/** The action in flight, so the button waits. */
		busy?: MatchAction | null;
		/** Why the last dispute did nothing. */
		error?: string | null;
		/** Opens the dispute dialog. The dialog's own button disputes. */
		ondispute: () => void;
	} = $props();
</script>

<!-- Under Details and not red: most confirmed matches are fine, so it asks nothing of the player. -->
<Section title="Something wrong?">
	<p class="max-w-md text-muted">{disputeSectionText(match)}</p>
	{#if error}
		<Alert variant="destructive" class="mt-4 max-w-md">
			<AlertDescription>{error}</AlertDescription>
		</Alert>
	{/if}
	<!-- The status panel offers Dispute on a pending match only, so the id is on the page once. -->
	<Button
		id="dispute-button"
		variant="outline"
		class="mt-4"
		onclick={() => busy === null && ondispute()}
		aria-disabled={busy !== null}
		aria-busy={busy === 'dispute'}
	>
		{disputeLabel(match)}
	</Button>
</Section>
