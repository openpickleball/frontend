<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { AGREEMENTS_REQUIRED_MESSAGE, isAgreementsRequired } from '#lib/api/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		BACK_TO_EVENTS,
		CHECKING,
		CHECK_AGAIN,
		LOADING_REPORT,
		NETWORK_PROBLEM,
		REPORT_ERROR,
		REPORT_NEEDS_TWO_FACTOR,
		REPORT_NOT_FOUND,
		REPORT_TITLE,
		STILL_CHECKING,
		TRY_AGAIN,
		TWO_FACTOR_LINK,
		rowsChecked
	} from '../copy.js';
	import { ResultsPoller } from '../results-poller.svelte.js';
	import ResultsReport from './results-report.svelte';

	/**
	 * The report page, `/organizer/results-files/{code}`: it follows the file while the backend
	 * checks it, then shows the report. Only the organizer member who uploaded it can read it.
	 * The poller stops when the page goes away or the account leaves.
	 */
	let { code }: { code: string } = $props();

	let poller = $state<ResultsPoller | null>(null);
	// One poller per address: only `code` starts a new one, never the poller's own state.
	$effect(() => {
		const current = new ResultsPoller(code);
		untrack(() => {
			poller = current;
			current.start();
		});
		return () => current.destroy();
	});

	// The report belongs to the account that read it. After it left, read again for the account
	// signed in now, once its memberships are known: the backend answers 404 to anyone but the
	// uploader. Signed out, the page waits for the guard to move on.
	const account = $derived(session.status === 'signed_in' ? session.email : null);
	// A member: memberships known and not empty. A non-member gets no organizer request or
	// wording here, only the loading state until the route answers not found.
	const known = $derived(session.isOrganizer);
	$effect(() => {
		const ready = account !== null && known;
		untrack(() => {
			if (ready && poller?.status === 'idle') poller.start();
		});
	});

	const status = $derived(poller?.status ?? 'loading');
	const file = $derived(poller?.file ?? null);
</script>

<svelte:head>
	<title>{REPORT_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Button
	variant="link"
	href={resolve(ROUTES.organizer)}
	class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
>
	<ArrowLeftIcon class="size-4" aria-hidden="true" />{BACK_TO_EVENTS}
</Button>

<div class="pt-4">
	<h1 class="page-title">{REPORT_TITLE}</h1>
</div>

{#if status === 'loading' || status === 'idle'}
	<LoadingState label={LOADING_REPORT} variant="detail" class="mt-8" />
{:else if status === 'pending'}
	<div class="mt-8 grid gap-2" role="status">
		<p class="flex items-center gap-2 text-base font-semibold text-secondary">
			<Spinner />{CHECKING}
		</p>
		{#if file && file.rows.length > 0}
			<p class="text-base text-muted">{rowsChecked(file.rows.length)}</p>
		{/if}
	</div>
{:else if status === 'stalled'}
	<Alert class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{STILL_CHECKING}</AlertTitle>
		<AlertAction>
			<Button variant="outline" size="sm" onclick={() => poller?.checkAgain()}>
				{CHECK_AGAIN}
			</Button>
		</AlertAction>
	</Alert>
{:else if status === 'not_found'}
	<p class="mt-8 max-w-md text-muted">{REPORT_NOT_FOUND}</p>
{:else if status === 'mfa'}
	<div class="mt-8 grid justify-items-start gap-4">
		<p class="max-w-md text-muted">{REPORT_NEEDS_TWO_FACTOR}</p>
		{#if session.mfaEnrolled !== true}
			<Button variant="outline" size="sm" href={resolve(ROUTES.twoFactor)}>
				{TWO_FACTOR_LINK}
			</Button>
		{/if}
	</div>
{:else if status === 'error'}
	<Alert variant="destructive" class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{REPORT_ERROR}</AlertTitle>
		{#if isAgreementsRequired(poller?.error)}
			<AlertDescription>{AGREEMENTS_REQUIRED_MESSAGE}</AlertDescription>
		{:else if poller?.error?.kind === 'network'}
			<AlertDescription>{NETWORK_PROBLEM}</AlertDescription>
		{/if}
		<AlertAction>
			<Button variant="outline" size="sm" onclick={() => poller?.checkAgain()}>{TRY_AGAIN}</Button>
		</AlertAction>
	</Alert>
{:else if (status === 'done' || status === 'failed') && file}
	<ResultsReport {file} />
{/if}
