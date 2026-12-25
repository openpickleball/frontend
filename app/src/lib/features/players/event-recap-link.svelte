<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { EVENT_PAGE_NAME } from './event-recap.js';
	import { EventRecapOffer } from './recap-view.svelte.js';

	/**
	 * The way to the event recap from your own match in it (frontend#915). It shows only once the
	 * backend says that the recap is ready, and nothing while that read is out or after a failure. Give
	 * it only on a confirmed match that the signed-in player played in.
	 */
	let {
		player,
		event,
		offer = new EventRecapOffer()
	}: {
		/** The signed-in player's own code. */
		player: string;
		event: { code: string; name: string };
		/** A seam for tests. */
		offer?: EventRecapOffer;
	} = $props();

	// Two texts, so another copy of the same match asks for nothing again.
	const own = $derived(player);
	const code = $derived(event.code);
	$effect(() => {
		const [mine, wanted] = [own, code];
		untrack(() => void offer.load(mine, [wanted]));
		return () => offer.cancel();
	});
</script>

{#if offer.found === code}
	<Section title={EVENT_PAGE_NAME}>
		{#snippet aside()}
			<SectionLink href={resolve(ROUTES.playerInsightsRecapEvent, { code: player, event: code })}>
				See your event recap
			</SectionLink>
		{/snippet}
		<p class="max-w-md wrap-anywhere text-muted">
			Your matches at {event.name}, in numbers.
		</p>
	</Section>
{/if}
