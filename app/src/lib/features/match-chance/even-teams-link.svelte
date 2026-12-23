<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { EVEN_LINK_TEXT, EVEN_LINK_TITLE, EVEN_NAME } from './copy.js';

	/** The way to Find even teams from Check your chance. */
	let { code }: { code: string } = $props();
</script>

<Section title={EVEN_LINK_TITLE}>
	{#snippet aside()}
		<SectionLink href={resolve(ROUTES.playerInsightsEvenTeams, { code })}>{EVEN_NAME}</SectionLink>
	{/snippet}
	<p class="max-w-md text-muted">{EVEN_LINK_TEXT}</p>
</Section>
