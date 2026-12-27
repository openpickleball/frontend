<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';

	/**
	 * The way to the Community page, last on your own Insights (frontend#794). The sentence says what
	 * the page shows today, so change it with each new stat.
	 */
	let {
		query = ''
	}: {
		/** The format pick, such as `?format=singles`, kept for the way back. */
		query?: string;
	} = $props();
</script>

<Section title="Community">
	{#snippet aside()}
		<SectionLink href={`${resolve(ROUTES.community)}${query}`}>Community page</SectionLink>
	{/snippet}
	<p class="max-w-md text-muted">
		See how ratings are spread among OPEN players, how they vary by age and gender, how many matches
		are played, and how OPEN's predictions turned out in a published test and in OPEN's own matches.
	</p>
</Section>
