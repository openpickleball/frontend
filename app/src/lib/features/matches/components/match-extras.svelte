<script lang="ts">
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { deltaClass } from '#lib/features/players/index.js';
	import { ratingChangeLabel } from '../format.js';

	/**
	 * The line under a match's date in every match row: the Event's name with a map pin, when the
	 * match has one, or the app that sent a match with no Event, and on the right the match's change
	 * to the player's own rating, when the backend sent one. Draws nothing when it has none of them.
	 */
	let {
		event,
		app = null,
		delta,
		testid
	}: {
		/** The Event's name, or null for a match with no Event. */
		event: string | null;
		/** "Sent by" and the app's name (`sentBy`), or null for a match no app sent. */
		app?: string | null;
		/** The change as sent, or null or undefined for none. Own matches only. */
		delta?: number | null;
		testid?: string;
	} = $props();
</script>

{#if event || app || (delta !== null && delta !== undefined)}
	<!-- `min-w-0` lets a long app name be cut short: in a grid it would widen the row instead. -->
	<!-- With large text on a phone the rating goes under the Event's name (frontend#862). -->
	<div
		class="flex min-w-0 items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted @max-3xs:flex-wrap"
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
		{#if delta !== null && delta !== undefined}
			<p
				class={['ml-auto flex-none tabular-nums', deltaClass(delta)]}
				data-testid="{testid}-rating"
			>
				{ratingChangeLabel(delta)}
			</p>
		{/if}
	</div>
{/if}
