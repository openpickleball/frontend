<script lang="ts">
	import { EVENT_PAGE_NAME, NO_EVENT_RECAP, eventTiles, eventUnlock } from './event-recap.js';
	import RecapBody from './recap-body.svelte';
	import type { EventRecapView } from './recap-view.svelte.js';
	import type { Sharer } from './types.js';

	/**
	 * The event recap page's body (frontend#915): your matches of one event, with no ratings. The
	 * section has the event's name once it is known.
	 */
	let {
		view,
		sharer
	}: {
		/** The parent owns it and loads it. */
		view: EventRecapView;
		/** Given only when the player may share. */
		sharer?: Sharer;
	} = $props();
</script>

<RecapBody
	{view}
	title={view.recap?.event.name ?? EVENT_PAGE_NAME}
	tiles={eventTiles}
	unlock={eventUnlock}
	missing={NO_EVENT_RECAP}
	{sharer}
/>
