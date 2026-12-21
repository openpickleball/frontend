<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet<[string]> } = $props();
</script>

<!-- The player's code gate, open for a made-up player. -->
{@render children('P-4RWN-8TQ')}
