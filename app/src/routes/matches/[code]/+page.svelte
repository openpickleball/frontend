<script lang="ts">
	import { MatchView, SimpleMatchView } from '#lib/features/matches/index.js';
	import { simpleView } from '#lib/features/simple-view/index.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<!-- In Simple view, a score to check has its own page (frontend#760). It hands every other match
	to the standard page. Each match gets its own Simple page, so nothing carries to the next one. -->
<div class="pt-4">
	{#if simpleView.active}
		{#key params.code}<SimpleMatchView code={params.code} />{/key}
	{:else}
		<MatchView code={params.code} />
	{/if}
</div>
