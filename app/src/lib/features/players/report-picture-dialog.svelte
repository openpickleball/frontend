<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		REPORT_REASON_LABELS,
		REPORT_REASON_ORDER,
		reportPictureNote
	} from './report-picture-copy.js';
	import ReportPictureFormDialog from './report-picture-form-dialog.svelte';
	import { reportPicture } from './services.js';

	/** "Report picture" on another player's profile. The reporter is never named. */
	let {
		code,
		name
	}: {
		/** The player whose picture it is, as the backend sent it. Sent, never shown. */
		code: string;
		/** Their name as shown on the profile. */
		name: string;
	} = $props();
</script>

<ReportPictureFormDialog
	note={reportPictureNote(name)}
	reasons={REPORT_REASON_ORDER.map((value) => ({ value, label: REPORT_REASON_LABELS[value] }))}
	returnTo={resolve('/players/[code]', { code })}
	send={(reason) => reportPicture(code, reason)}
/>
