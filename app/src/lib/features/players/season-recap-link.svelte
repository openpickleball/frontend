<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { RECAP_PAGE_NAME, recapQuery, recapTitle } from './season-recap.js';

	/**
	 * The way to the season recap from your own Insights (frontend#807). Show it only for a year
	 * whose recap is ready (`RecapOffer`).
	 */
	let {
		code,
		year,
		thisYear,
		query = ''
	}: {
		code: string;
		year: number;
		/** The year under way, whose recap is "so far". */
		thisYear: number;
		/** The format pick, such as `?format=singles`, kept for the way back. */
		query?: string;
	} = $props();
</script>

<Section title={RECAP_PAGE_NAME}>
	{#snippet aside()}
		<SectionLink
			href={`${resolve(ROUTES.playerInsightsRecap, { code })}${recapQuery(year, query)}`}
		>
			See your recap
		</SectionLink>
	{/snippet}
	<p class="max-w-md text-muted">
		{recapTitle(year, thisYear)}, from the matches that count.
	</p>
</Section>
