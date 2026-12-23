<script lang="ts">
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { deltaClass } from '#lib/features/players/index.js';
	import type { RatingLine } from '../format.js';

	/**
	 * The line under a match's date in every match row: the Event's name with a map pin, when the
	 * match has one, or the app that sent a match with no Event, and on the right what the match did
	 * to the player's own rating (`ratingLine`). Draws nothing when it has none of them.
	 */
	let {
		event,
		app = null,
		rating = null,
		testid
	}: {
		/** The Event's name, or null for a match with no Event. */
		event: string | null;
		/** "Sent by" and the app's name (`sentBy`), or null for a match no app sent. */
		app?: string | null;
		/** The rating line, or null for none. Own matches only. */
		rating?: RatingLine | null;
		testid?: string;
	} = $props();

	// A rise or a fall has a color and is a short number, which stays beside the name. Anything
	// else is words, with no color.
	const color = $derived(deltaClass(rating?.delta));
</script>

{#if event || app || rating}
	<!-- `min-w-0` lets a long app name be cut short: in a grid it would widen the row instead. -->
	<!-- Words go under a name they don't fit beside, so the name keeps its room (frontend#921). With
	     large text on a phone a number does too (frontend#862). -->
	<div
		class={[
			'flex min-w-0 items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted',
			color ? '@max-3xs:flex-wrap' : 'flex-wrap'
		]}
	>
		{#if event}
			<p class="flex min-w-0 items-baseline gap-1 wrap-anywhere" data-testid="{testid}-event">
				<MapPinIcon class="size-4 flex-none translate-y-0.5" aria-hidden="true" />
				{event}
			</p>
		{:else if app}
			<!-- No map pin, which marks a place. -->
			<p class="min-w-0 truncate" data-testid="{testid}-app">{app}</p>
		{/if}
		{#if rating}
			<p
				class={['ml-auto', color ? ['flex-none tabular-nums', color] : 'min-w-0 text-right']}
				data-testid="{testid}-rating"
			>
				{rating.text}
			</p>
		{/if}
	</div>
{/if}
