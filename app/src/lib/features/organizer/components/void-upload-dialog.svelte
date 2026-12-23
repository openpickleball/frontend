<script lang="ts">
	import type { EventMatch, OrganizerEvent, UploadSummary, UploadVoid } from '#lib/domain/index.js';
	import { inTrial } from '../change-window.js';
	import { MAY_RUN, uploadVoidProblem, type ChangeProblem } from '../event-match-problem.js';
	import { VoidNotSent, voidUpload } from '../services.js';
	import {
		VOID_IN_TRIAL,
		VOID_THEN_UPLOAD,
		VOID_UPLOAD_SUBMIT,
		VOID_UPLOAD_TITLE,
		VOID_WHILE_CHECKING,
		tooOldNote,
		voidSoFarMeans,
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
		mayRun,
		moot,
		onstarted,
		onrefused,
		onunclear,
		onclosed
	}: {
		open?: boolean;
		event: OrganizerEvent;
		upload: UploadSummary;
		matches: readonly EventMatch[];
		/** An earlier send of this dialog may have started a void, and nothing has said since. */
		mayRun: boolean;
		moot: boolean;
		onstarted: (run: UploadVoid) => void;
		onrefused: (problem: ChangeProblem) => void;
		onunclear: () => void;
		onclosed: () => void;
	} = $props();

	const trial = $derived(inTrial(event));
	const going = $derived(voidable(matches, trial));
	/** The page may not have every match of a file still being checked, so that gets no number. */
	const checking = $derived(upload.status === 'pending');
	const means = $derived.by(() => {
		const when = formatWhen(upload.createdAt);
		return checking ? voidSoFarMeans(when) : voidUploadMeans(going.length, when);
	});
	/** A second send that never went out says nothing about the first one. */
	const problemOf = (cause: unknown) =>
		mayRun && cause instanceof VoidNotSent ? MAY_RUN : uploadVoidProblem(cause);
	const tooOld = $derived(tooOldToUpload(going));
</script>

<ReasonDialog
	bind:open
	title={VOID_UPLOAD_TITLE}
	{means}
	submitLabel={VOID_UPLOAD_SUBMIT}
	send={(reason) => voidUpload(upload.code, reason)}
	{problemOf}
	{moot}
	ondone={onstarted}
	{onrefused}
	{onunclear}
	{onclosed}
>
	{#if checking}<p>{VOID_WHILE_CHECKING}</p>{/if}
	{#if trial}<p>{VOID_IN_TRIAL}</p>{/if}
	{#if tooOld > 0 && !checking}<p>{tooOldNote(tooOld, !trial)}</p>{/if}
	<p>{VOID_THEN_UPLOAD}</p>
</ReasonDialog>
