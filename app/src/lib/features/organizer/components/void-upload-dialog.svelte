<script lang="ts">
	import type { EventMatch, OrganizerEvent, UploadSummary, UploadVoid } from '#lib/domain/index.js';
	import { inTrial } from '../change-window.js';
	import { uploadVoidProblem, type ChangeProblem } from '../event-match-problem.js';
	import { voidUpload } from '../services.js';
	import {
		VOID_IN_TRIAL,
		VOID_THEN_UPLOAD,
		VOID_UPLOAD_SUBMIT,
		VOID_UPLOAD_TITLE,
		VOID_WHILE_CHECKING,
		tooOldNote,
		voidUploadMeans
	} from '../upload-copy.js';
	import { tooOldToUpload, voidable } from '../upload-rows.js';
	import { formatWhen } from '../verification-format.js';
	import ReasonDialog from './reason-dialog.svelte';

	/**
	 * Voids every match of an upload. It says how many at most, because the backend decides about
	 * each one. `ReasonDialog` says when each callback runs.
	 */
	let {
		open = $bindable(false),
		event,
		upload,
		matches,
		known,
		onstarted,
		onrefused,
		onclosed
	}: {
		open?: boolean;
		event: OrganizerEvent;
		upload: UploadSummary;
		matches: readonly EventMatch[];
		/** When the last void the page knows of started, or null. See `voidUpload`. */
		known: string | null;
		onstarted: (run: UploadVoid) => void;
		onrefused: (problem: ChangeProblem) => void;
		onclosed: () => void;
	} = $props();

	const trial = $derived(inTrial(event));
	const going = $derived(voidable(matches, trial));
	const tooOld = $derived(tooOldToUpload(going));
</script>

<ReasonDialog
	bind:open
	title={VOID_UPLOAD_TITLE}
	means={voidUploadMeans(going.length, formatWhen(upload.createdAt))}
	submitLabel={VOID_UPLOAD_SUBMIT}
	send={(reason) => voidUpload(upload.code, reason, { known })}
	problemOf={uploadVoidProblem}
	ondone={onstarted}
	{onrefused}
	{onclosed}
>
	{#if upload.status === 'pending'}<p>{VOID_WHILE_CHECKING}</p>{/if}
	{#if trial}<p>{VOID_IN_TRIAL}</p>{/if}
	{#if tooOld > 0}<p>{tooOldNote(tooOld, !trial)}</p>{/if}
	<p>{VOID_THEN_UPLOAD}</p>
</ReasonDialog>
