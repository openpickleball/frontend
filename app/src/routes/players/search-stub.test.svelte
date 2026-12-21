<script lang="ts">
	let {
		kind,
		query = '',
		onsearch
	}: { kind: string; query?: string; onsearch?: (text: string) => void } = $props();
</script>

<p>{kind} search for "{query}"</p>
{#if onsearch}
	<button type="button" onclick={() => onsearch('kit')}>Stand-in Search</button>
{/if}
