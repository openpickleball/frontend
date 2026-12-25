<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { MONTH_PAGE_NAME, monthQuery, monthTitle } from './month-recap.js';

	/**
	 * The way to the month recap from your own Insights (frontend#915). Show it only for a month whose
	 * recap is ready (`MonthRecapOffer`).
	 */
	let {
		code,
		month,
		thisMonth,
		query = ''
	}: {
		code: string;
		/** Such as `2026-09`. */
		month: string;
		/** The month under way, whose recap is "so far". */
		thisMonth: string;
		/** The format pick, such as `?format=singles`, kept for the way back. */
		query?: string;
	} = $props();
</script>

<Section title={MONTH_PAGE_NAME}>
	{#snippet aside()}
		<SectionLink
			href={`${resolve(ROUTES.playerInsightsRecapMonth, { code })}${monthQuery(month, query)}`}
		>
			See your month
		</SectionLink>
	{/snippet}
	<p class="max-w-md text-muted">
		{monthTitle(month, thisMonth)}, in numbers.
	</p>
</Section>
