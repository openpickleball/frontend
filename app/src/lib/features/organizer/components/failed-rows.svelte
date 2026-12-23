<script lang="ts">
	import { onMount } from 'svelte';
	import { isAppError, type AppErrorKind } from '#lib/api/index.js';
	import type { ResultsFile, UploadSummary } from '#lib/domain/index.js';
	import { LoadError } from '#lib/features/matches/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { AccountChanged, getResultsFile } from '../services.js';
	import {
		FAILED_ROWS_LIST,
		FAILED_ROWS_TITLE,
		LOADING_FAILED_ROWS,
		failedForUploader,
		failedRow,
		issueText
	} from '../upload-copy.js';

	/**
	 * The rows of an upload that failed, each with its number and every reason. Only the member who
	 * uploaded the file may read them, so another one gets how many there are and the app asks for
	 * no report. A failed row has no name anywhere, because the report never repeats one.
	 */
	let { upload }: { upload: UploadSummary } = $props();

	let rows = $state.raw<ResultsFile['rows'] | null>(null);
	let failed = $state<{ kind: AppErrorKind | null } | null>(null);
	let reads = 0;

	async function load(): Promise<boolean> {
		const mine = ++reads;
		failed = null;
		try {
			const file = await getResultsFile(upload.code);
			if (mine !== reads) return false;
			rows = file.rows.filter((row) => row.result === 'failed');
		} catch (error) {
			if (mine !== reads || error instanceof AccountChanged) return false;
			failed = { kind: isAppError(error) ? error.kind : null };
		}
		return true;
	}

	onMount(() => {
		if (upload.canReadReport) void load();
		return () => reads++;
	});
</script>

<Section title={FAILED_ROWS_TITLE} tabindex={-1} class="outline-none">
	{#if !upload.canReadReport}
		<p class="max-w-md">{failedForUploader(upload.failed)}</p>
	{:else if failed}
		<LoadError kind={failed.kind} onretry={load} list={FAILED_ROWS_LIST} />
	{:else if rows === null}
		<LoadingState label={LOADING_FAILED_ROWS} />
	{:else}
		<dl class="divide-y divide-line">
			{#each rows as row (row.row)}
				<div class="grid gap-1 py-2">
					<dt class="font-semibold text-secondary">{failedRow(row.row)}</dt>
					{#each row.issues as issue, index (index)}
						<dd class="max-w-md wrap-anywhere">{issueText(issue)}</dd>
					{/each}
				</div>
			{/each}
		</dl>
	{/if}
</Section>
