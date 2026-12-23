<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import PlayerCardDialog from './player-card-dialog.svelte';

	/** Opens the player card's dialog from a button, as Home does, so a test can open it again. */
	let props: Omit<ComponentProps<typeof PlayerCardDialog>, 'open'> = $props();
	let open = $state(false);
</script>

<button type="button" onclick={() => (open = true)}>Open</button>
<PlayerCardDialog {...props} bind:open />
