<script lang="ts">
	import ShareCardDialog from './share-card-dialog.svelte';
	import { ratingCard } from './share-card.js';
	import type { Rating } from './types.js';

	/** The share card of a rating tile on your own Home (frontend#797). */
	let {
		rating,
		name
	}: {
		rating: Rating;
		/** The player's display name, shown on the picture only when the switch is on. */
		name: string | null;
	} = $props();
</script>

<ShareCardDialog card={ratingCard(rating)} {name} testid="share-rating-{rating.format}" />
