<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ReportSection } from '#lib/features/organizer-reports/index.js';
	import { REPORT_CLUB } from '../copy.js';
	import { reportClub } from '../services.js';

	/** The club page's report section. The club's admins never learn of a report. */
	let { club }: { club: { club: string; name: string } } = $props();
</script>

<ReportSection
	id="report-club"
	about={club.club}
	texts={REPORT_CLUB}
	returnTo={resolve(ROUTES.club, { code: club.club })}
	send={(reason) => reportClub(club.club, reason)}
>
	{#snippet subject()}
		Club: <span class="wrap-anywhere text-secondary">{club.name}</span>
	{/snippet}
</ReportSection>
