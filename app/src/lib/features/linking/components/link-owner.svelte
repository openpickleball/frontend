<script lang="ts">
	import type { OpenComponents } from '#lib/api/index.js';

	/** Who runs an app, in the same words on the consent page and on Connected apps. Text only. */
	let { owner }: { owner: OpenComponents['schemas']['LinkOwnerOut'] } = $props();
</script>

{#if owner.kind === 'organizer'}
	It is run by {owner.name} ({owner.organizer}).
{:else}
	It's a partner platform. OPEN doesn't run it.
{/if}
