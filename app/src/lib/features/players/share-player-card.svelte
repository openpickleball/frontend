<script lang="ts">
	import LateDialogButton from './late-dialog-button.svelte';
	import type { Rating } from './types.js';

	/**
	 * "Share your player card" on your own Home (frontend#922), under the ratings the card is made
	 * of. Show it only where `canShareCard` allows it.
	 */
	let {
		load = () => import('./player-card-dialog.svelte'),
		...player
	}: {
		/** Your Doubles and Singles ratings, in the order to draw them: one or two. */
		ratings: readonly Rating[];
		code: string;
		name: string | null;
		city: string;
		region: string;
		/** The address of your profile picture, or null when you have none. */
		picture: string | null;
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./player-card-dialog.svelte')>;
	} = $props();
</script>

<LateDialogButton
	label="Share your player card"
	failed="Your player card didn't load."
	id="player-card-not-loaded"
	props={player}
	{load}
/>
