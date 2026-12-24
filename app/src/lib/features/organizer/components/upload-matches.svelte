<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		isAgreementsRequired,
		isAppError,
		type AppError
	} from '#lib/api/index.js';
	import type { EventMatch, OrganizerEvent, UploadSummary } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import {
		CHECK_AGAIN,
		DUPLICATES_LABEL,
		NETWORK_PROBLEM,
		RESULT_LABELS,
		SUMMARY_TITLE,
		TRY_AGAIN,
		fileErrorCopy
	} from '../copy.js';
	import {
		AccountChanged,
		findEventUpload,
		listUploadMatches,
		noteVoidedUpload,
		noteUploadMatches
	} from '../services.js';
	import {
		LOADING_UPLOAD,
		MATCHES_NOW,
		NO_MATCHES_YET,
		NO_RECORDED_MATCHES,
		REPORT_LINK,
		UPLOAD_LOAD_ERROR,
		UPLOAD_MATCHES_LABEL,
		UPLOAD_MATCHES_TITLE,
		UPLOAD_NOT_FOUND,
		UPLOAD_STILL_CHECKING,
		UPLOAD_STILL_CHECKING_TEXT,
		WHEN_CHECKED,
		uploadedAt
	} from '../upload-copy.js';
	import { statusCounts, uploadGroups } from '../upload-rows.js';
	import { formatWhen } from '../verification-format.js';
	import FailedRows from './failed-rows.svelte';
	import MatchTable from './match-table.svelte';
	import { VoidPoller } from '../void-poller.svelte.js';
	import VoidProgress from './void-progress.svelte';
	import VoidUpload from './void-upload.svelte';

	/**
	 * What an upload recorded, as its matches stand now, and the rows that failed. The page makes a
	 * new one for another account, Event or file, so an answer that lands after that is dropped here.
	 */
	let { event, file, focusTitle }: { event: OrganizerEvent; file: string; focusTitle: () => void } =
		$props();

	let found = $state.raw<{ upload: UploadSummary; matches: EventMatch[] } | null>(null);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let problem = $state.raw<AppError | null>(null);
	let reads = 0;
	let progress = $state<HTMLDivElement | null>(null);

	// Not derived: the page makes a new one of this component for another Event or file.
	const poller = untrack(() => new VoidPoller(file, { onfinished: () => void afterVoid() }));

	/**
	 * A finished void changed the matches, and the member's own copies of them. The copies the page
	 * knows of go before the read, which can fail, and `load` finds any others.
	 */
	async function afterVoid() {
		noteVoidedUpload(found?.matches ?? []);
		await reload();
	}

	/**
	 * Reads the upload and its matches. What is on screen stays until then, and when it fails.
	 * False when a newer read took over, or the account left.
	 */
	async function load(): Promise<boolean> {
		const mine = ++reads;
		status = 'loading';
		try {
			const upload = await findEventUpload(event.code, file);
			const matches = upload ? await listUploadMatches(event.code, upload.code) : [];
			if (mine !== reads) return false;
			noteUploadMatches(matches);
			found = upload && { upload, matches };
			status = upload ? 'ready' : 'missing';
		} catch (error) {
			if (mine !== reads || error instanceof AccountChanged) return false;
			problem = isAppError(error) ? error : null;
			status = 'error';
		}
		return true;
	}

	/** What had focus when a reload started, until the last one is over. */
	let held: Element | null = null;

	/** Check again and Try again can be gone after the read, so focus then goes to the title. */
	async function reload(press?: MouseEvent) {
		const focused = document.activeElement;
		if (press) held = press.currentTarget as Element;
		else if (focused && focused !== document.body) held = focused;
		if (!(await load())) return;
		await tick();
		const lost = document.activeElement === null || document.activeElement === document.body;
		if (held && !held.isConnected && lost) focusTitle();
		held = null;
	}

	/** A file that is still being checked may be voided by another member meanwhile. */
	function checkAgain(press: MouseEvent) {
		poller.checkAgain();
		void reload(press);
	}

	onMount(() => {
		void load();
		poller.start();
		return () => {
			reads++;
			poller.destroy();
		};
	});

	const recorded = $derived(
		found && [
			{ id: 'recorded', label: RESULT_LABELS.recorded, value: found.upload.recorded },
			{ id: 'duplicates', label: DUPLICATES_LABEL, value: found.upload.duplicates },
			{ id: 'failed', label: RESULT_LABELS.failed, value: found.upload.failed }
		]
	);
	const now = $derived(found && statusCounts(found.matches));
	const groups = $derived(found && uploadGroups(event.code, found.matches));
</script>

{#snippet figure(testid: string, label: string, value: number)}
	<div class="grid content-start gap-1">
		<dt class="text-base text-muted">{label}</dt>
		<dd class="text-2xl font-semibold text-secondary tabular-nums" data-testid={testid}>{value}</dd>
	</div>
{/snippet}

{#if status === 'error'}
	<Alert variant="destructive" class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{UPLOAD_LOAD_ERROR}</AlertTitle>
		{#if isAgreementsRequired(problem)}
			<AlertDescription>{AGREEMENTS_REQUIRED_MESSAGE}</AlertDescription>
		{:else if problem?.kind === 'network'}
			<AlertDescription>{NETWORK_PROBLEM}</AlertDescription>
		{/if}
		<AlertAction>
			<Button variant="outline" size="sm" onclick={reload}>{TRY_AGAIN}</Button>
		</AlertAction>
	</Alert>
{/if}
{#if status === 'missing'}
	<p class="mt-8 max-w-md text-muted">{UPLOAD_NOT_FOUND}</p>
{:else if found && recorded && now && groups}
	{const { upload, matches } = $derived(found)}
	<p class="mt-4 text-muted">{uploadedAt(formatWhen(upload.createdAt))}</p>
	{#if poller.value}
		<VoidProgress
			{event}
			run={poller.value}
			phase={poller.phase}
			sure={poller.sure}
			oncheck={() => poller.checkAgain()}
			bind:ref={progress}
		/>
	{/if}
	{#if upload.status === 'pending'}
		<Alert class="mt-8">
			<ClockIcon aria-hidden="true" />
			<AlertTitle>{UPLOAD_STILL_CHECKING}</AlertTitle>
			<AlertDescription>{UPLOAD_STILL_CHECKING_TEXT}</AlertDescription>
			{#if status !== 'error'}
				<AlertAction>
					<Button
						variant="outline"
						size="sm"
						aria-disabled={status === 'loading'}
						onclick={(press) => {
							if (status !== 'loading') checkAgain(press);
						}}
					>
						{CHECK_AGAIN}
					</Button>
				</AlertAction>
			{/if}
		</Alert>
	{:else if upload.status === 'failed'}
		<Alert variant="destructive" class="mt-8">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{fileErrorCopy(upload.error)}</AlertTitle>
		</Alert>
	{/if}

	<Section title={SUMMARY_TITLE}>
		{#snippet aside()}
			{#if upload.canReadReport}
				<SectionLink href={resolve('/organizer/results-files/[code]', { code: upload.code })}>
					{REPORT_LINK}
				</SectionLink>
			{/if}
		{/snippet}
		<div class="grid gap-8">
			<div class="grid gap-4">
				<h3 class="text-base font-semibold text-secondary">{WHEN_CHECKED}</h3>
				<dl class="flex flex-wrap gap-x-8 gap-y-4">
					{#each recorded as count (count.id)}
						{@render figure(`count-${count.id}`, count.label, count.value)}
					{/each}
				</dl>
			</div>
			<div class="grid gap-4">
				<h3 class="text-base font-semibold text-secondary">{MATCHES_NOW}</h3>
				<dl class="flex flex-wrap gap-x-8 gap-y-4">
					{#each now as count (count.status)}
						{@render figure(`now-${count.status}`, count.label, count.count)}
					{/each}
				</dl>
			</div>
		</div>
	</Section>

	<VoidUpload
		{event}
		{upload}
		{matches}
		{poller}
		onclosed={() => (progress ? progress.focus() : focusTitle())}
	/>

	<Section title={UPLOAD_MATCHES_TITLE}>
		{#if matches.length > 0}
			<MatchTable label={UPLOAD_MATCHES_LABEL} {groups} />
		{:else}
			<p class="max-w-md text-muted">
				{upload.status === 'pending' ? NO_MATCHES_YET : NO_RECORDED_MATCHES}
			</p>
		{/if}
	</Section>

	{#if upload.failed > 0}
		<!-- A file checked further has more of them. -->
		{#key upload.failed}
			<FailedRows {upload} />
		{/key}
	{/if}
{:else if status === 'loading'}
	<LoadingState label={LOADING_UPLOAD} variant="page" />
{/if}
