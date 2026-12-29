<script lang="ts">
	import { resolve } from '$app/paths';
	import type { MatchCode } from '#lib/domain/index.js';
	import {
		DIALOG_TITLE,
		OPEN_BUTTON,
		REASON_LABELS,
		REASON_ORDER,
		REPORT_NOTE,
		SECTION_TEXT,
		SECTION_TITLE,
		STATE_TEXT,
		type ReportTexts
	} from '../copy.js';
	import { reportOrganizer, type OrganizerReportReason } from '../services.js';
	import ReportSection from './report-section.svelte';

	/**
	 * The match page's "Event organizer" section: one sentence and a button that opens the report
	 * dialog. It shows the Event's name only. The organizer is never named, and its code is only
	 * sent, never shown.
	 */
	let {
		event,
		matchCode
	}: {
		/** The match's Event: its name, and its organizer's code to send the report to. */
		event: { name: string; organizer: string };
		/** The match the page shows, for the sign-in link and the kept answer. */
		matchCode: MatchCode;
	} = $props();

	const texts: ReportTexts<OrganizerReportReason> = {
		title: SECTION_TITLE,
		text: SECTION_TEXT,
		button: OPEN_BUTTON,
		dialogTitle: DIALOG_TITLE,
		reasons: REASON_ORDER.map((value) => ({ value, label: REASON_LABELS[value] })),
		note: REPORT_NOTE,
		states: STATE_TEXT
	};
</script>

<ReportSection
	id="report-organizer"
	about={matchCode}
	{texts}
	returnTo={resolve('/matches/[code]', { code: matchCode })}
	send={(reason) => reportOrganizer(event.organizer, reason)}
>
	{#snippet subject()}
		Event: <span class="break-words text-secondary">{event.name}</span>
	{/snippet}
</ReportSection>
