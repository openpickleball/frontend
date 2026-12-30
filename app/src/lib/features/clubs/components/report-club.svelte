<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ReportSection } from '#lib/features/organizer-reports/index.js';
	import { ReportPictureFormDialog } from '#lib/features/players/index.js';
	import { REPORT_CLUB } from '../copy.js';
	import {
		PICTURE_ALREADY_REPORTED,
		PICTURE_REPORT_NOTE,
		PICTURE_REPORT_REASONS
	} from '../picture-copy.js';
	import { reportClubPicture } from '../picture-services.js';
	import { reportClub } from '../services.js';

	/**
	 * The club page's report section, with a second report while the club has a picture. The club's
	 * admins never learn of either.
	 */
	let { club }: { club: { club: string; name: string; picture: object | null } } = $props();

	const returnTo = $derived(resolve(ROUTES.club, { code: club.club }));
</script>

<ReportSection
	id="report-club"
	about={club.club}
	texts={REPORT_CLUB}
	{returnTo}
	send={(reason) => reportClub(club.club, reason)}
>
	{#snippet subject()}
		Club: <span class="wrap-anywhere text-secondary">{club.name}</span>
	{/snippet}
	{#snippet more()}
		{#if club.picture}
			<ReportPictureFormDialog
				note={PICTURE_REPORT_NOTE}
				reasons={PICTURE_REPORT_REASONS}
				{returnTo}
				alreadyReported={PICTURE_ALREADY_REPORTED}
				send={(reason) => reportClubPicture(club.club, reason)}
			/>
		{/if}
	{/snippet}
</ReportSection>
