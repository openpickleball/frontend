<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { LINK_TEXT, LINK_TITLE, PAGE_NAME } from './copy.js';

	/** The way to the page from your own Insights. `query` keeps the picked format. */
	let { code, query = '' }: { code: string; query?: string } = $props();
</script>

<Section title={LINK_TITLE}>
	{#snippet aside()}
		<SectionLink href={`${resolve(ROUTES.playerInsightsChance, { code })}${query}`}>
			{PAGE_NAME}
		</SectionLink>
	{/snippet}
	<p class="max-w-md text-muted">{LINK_TEXT}</p>
</Section>
