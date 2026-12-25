<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES, type ResultRowKind, type ResultsFile } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge, type BadgeVariant } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import {
		Table,
		TableBody,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '#lib/ui/table/index.js';
	import {
		BACK_TO_ORGANIZE,
		DUPLICATES_LABEL,
		FAILED_ROWS_ONLY,
		LOCATION_SHOWN,
		NO_MATCH,
		ONLY_GOOD_ROWS,
		RESULT_LABELS,
		REPORT_COLUMNS,
		ROWS_LABEL,
		ROWS_TABLE_LABEL,
		SUMMARY_TITLE,
		UPLOAD_ANCHOR,
		UPLOAD_FIXED,
		WARNING,
		fileErrorCopy,
		gameRules
	} from '../copy.js';
	import { SEE_UPLOAD, issueText } from '../upload-copy.js';

	/**
	 * A results file's report: the counts, a whole-file failure, and each row in file order with
	 * its result, its match code (as text: the uploader may not be able to read the match) and
	 * its issues and warnings. It shows only what `ResultsFileOut` gives, which never repeats a
	 * name, a player ID or any other cell of the file. Up to 1000 rows: each row is plain markup.
	 */
	let { file }: { file: ResultsFile } = $props();

	let failedOnly = $state(false);
	const rows = $derived(failedOnly ? file.rows.filter((r) => r.result === 'failed') : file.rows);

	const BADGES: Record<ResultRowKind, BadgeVariant> = {
		recorded: 'confirmed',
		duplicate: 'neutral',
		failed: 'disputed'
	};

	const counts = $derived([
		{ id: 'recorded', label: RESULT_LABELS.recorded, value: file.recorded },
		{ id: 'duplicates', label: DUPLICATES_LABEL, value: file.duplicates },
		{ id: 'failed', label: RESULT_LABELS.failed, value: file.failed }
	]);
</script>

{#if file.status === 'failed'}
	<Alert variant="destructive" class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{fileErrorCopy(file.error)}</AlertTitle>
	</Alert>
{/if}

<Section title={SUMMARY_TITLE}>
	<dl class="grid grid-cols-3 gap-4">
		{#each counts as count (count.id)}
			<div class="grid gap-1">
				<dt class="text-base text-muted">{count.label}</dt>
				<dd
					class="text-2xl font-semibold text-secondary tabular-nums"
					data-testid="count-{count.id}"
				>
					{count.value}
				</dd>
			</div>
		{/each}
	</dl>
	<dl class="mt-4 grid gap-1">
		{#each gameRules(file) as { label, value } (label)}
			<div class="flex flex-wrap gap-x-2">
				<dt class="text-base text-muted">{label}</dt>
				<dd class="text-base text-secondary">{value}</dd>
			</div>
		{/each}
		{#if file.location}
			<div class="flex flex-wrap gap-x-2">
				<dt class="text-base text-muted">{LOCATION_SHOWN}</dt>
				<dd class="text-base text-secondary">{file.location}</dd>
			</div>
		{/if}
	</dl>
	<p class="mt-4 max-w-md text-base text-muted">{ONLY_GOOD_ROWS}</p>
</Section>

{#if file.rows.length > 0}
	<Section title={ROWS_LABEL}>
		{#snippet aside()}
			{#if file.failed > 0}
				<div class="flex items-center gap-3">
					<Switch id="failed-only" bind:checked={failedOnly} />
					<Label for="failed-only">{FAILED_ROWS_ONLY}</Label>
				</div>
			{/if}
		{/snippet}
		<Table region={ROWS_TABLE_LABEL}>
			<TableHeader>
				<TableRow>
					<TableHead>{REPORT_COLUMNS.row}</TableHead>
					<TableHead>{REPORT_COLUMNS.result}</TableHead>
					<TableHead>{REPORT_COLUMNS.match}</TableHead>
					<TableHead>{REPORT_COLUMNS.details}</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{#each rows as row (row.row)}
					<TableRow>
						<TableCell class="tabular-nums">{row.row}</TableCell>
						<TableCell>
							<Badge variant={BADGES[row.result]}>{RESULT_LABELS[row.result]}</Badge>
						</TableCell>
						<TableCell class="font-mono text-sm">{row.match ?? NO_MATCH}</TableCell>
						<TableCell class="min-w-64 whitespace-normal">
							{#if row.issues.length + row.warnings.length > 0}
								<ul class="grid gap-1">
									{#each row.issues as issue, index (index)}
										<li data-kind="issue" class="text-danger">{issueText(issue)}</li>
									{/each}
									{#each row.warnings as warning, index (index)}
										<li data-kind="warning" class="text-muted">
											<span class="font-semibold">{WARNING}</span>
											{issueText(warning)}
										</li>
									{/each}
								</ul>
							{/if}
						</TableCell>
					</TableRow>
				{/each}
			</TableBody>
		</Table>
	</Section>
{/if}

<div class="mt-12 flex flex-wrap gap-3">
	<Button href="{resolve('/organizer/events/[code]', { code: file.event })}#{UPLOAD_ANCHOR}">
		{UPLOAD_FIXED}
	</Button>
	<Button
		href={resolve('/organizer/events/[code]/uploads/[file]', { code: file.event, file: file.code })}
		variant="outline"
	>
		{SEE_UPLOAD}
	</Button>
	<Button href={resolve(ROUTES.organizer)} variant="outline">{BACK_TO_ORGANIZE}</Button>
</div>
