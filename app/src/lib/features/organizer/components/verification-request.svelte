<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleQuestionMarkIcon from '@lucide/svelte/icons/circle-question-mark';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { isAppError, waitText } from '#lib/api/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge, type BadgeVariant } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import WithdrawVerificationDialog from './withdraw-verification-dialog.svelte';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		AccountChanged,
		checkVerificationRequest,
		getVerificationRequest,
		type CheckState,
		type VerificationRequest
	} from '../services.js';
	import {
		ANSWER_BY_UPDATING,
		CHECKS_FAILED,
		CHECKS_GONE,
		CHECKS_RUNNING,
		CHECKS_SLOW,
		CHECKS_TEXT,
		CHECKS_TITLE,
		CHECK_AGAIN,
		CHECK_LABELS,
		COPY_VALUE,
		DNS_TITLE,
		DOMAIN_CHECK,
		EXAMPLE_HOST,
		FILE_TITLE,
		LISTINGS_CHECK,
		NETWORK_PROBLEM,
		PUBLISH_TEXT,
		PUBLISH_TITLE,
		PUBLISH_VALUE,
		QUESTION_CLOSES,
		QUESTION_TITLE,
		VALUE_COPIED,
		WITHDRAW,
		WITHDRAW_TITLE,
		withdrawText,
		answerBy,
		checksLimit,
		lastChecked
	} from '../verification-copy.js';
	import { formatDeadline, formatWhen } from '../verification-format.js';
	import { RECHECK_DELAY_MS, RECHECK_READS } from '../verification-timing.js';

	/**
	 * The open request: a moderator's question when one is open, the checks with Check again, and
	 * the value to publish. The checks run in the background, so after Check again the request is
	 * read again a few times until they report. Display only: the backend decides who may see it.
	 */
	let {
		organizer,
		name,
		request,
		onupdate,
		onanswer,
		onwithdrawn,
		onsettled,
		onmfarequired
	}: {
		organizer: string;
		/** The organizer's name. */
		name: string;
		request: VerificationRequest;
		/** A newer reading of the request. */
		onupdate: (request: VerificationRequest) => void;
		/** Open the answer form. */
		onanswer: () => void;
		/** The request was withdrawn. */
		onwithdrawn: () => void;
		/** The request was not open any more: read it again. */
		onsettled: () => void;
		/** The account has no two-factor. */
		onmfarequired: () => void;
	} = $props();

	let withdrawOpen = $state(false);
	let withdrawButton = $state<HTMLButtonElement | null>(null);

	let busy = $state(false);
	let running = $state(false);
	let problem = $state('');
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	const variant: Record<CheckState, BadgeVariant> = {
		not_run: 'pending',
		passed: 'confirmed',
		failed: 'warning'
	};
	const checks = $derived([
		{ name: DOMAIN_CHECK, state: request.domainCheck, at: request.domainCheckedAt },
		{ name: LISTINGS_CHECK, state: request.listingCheck, at: request.listingsCheckedAt }
	]);
	const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

	/** Reads the request until the listing check has a time newer than `before`. */
	async function watch(before: string | null) {
		running = true;
		try {
			for (let read = 0; read < RECHECK_READS; read++) {
				await sleep(RECHECK_DELAY_MS);
				if (destroyed) return;
				const next = await getVerificationRequest(organizer);
				if (destroyed) return;
				if (!next) {
					problem = CHECKS_GONE;
					return;
				}
				onupdate(next);
				if (next.listingsCheckedAt && next.listingsCheckedAt !== before) return;
			}
			problem = CHECKS_SLOW;
		} finally {
			running = false;
		}
	}

	async function checkAgain() {
		if (busy || running) return;
		busy = true;
		problem = '';
		const before = request.listingsCheckedAt;
		try {
			onupdate(await checkVerificationRequest(organizer));
			busy = false;
			await watch(before);
		} catch (error) {
			if (error instanceof AccountChanged || destroyed) return;
			if (isAppError(error) && error.status === 429) {
				problem = checksLimit(waitText(error.retryAfter ?? null));
			} else if (isAppError(error) && error.status === 404) problem = CHECKS_GONE;
			else if (isAppError(error) && error.kind === 'network') problem = NETWORK_PROBLEM;
			else problem = CHECKS_FAILED;
		} finally {
			busy = false;
		}
	}

	// A request just sent has not been checked yet: wait for the checks the backend runs.
	onMount(() => {
		if (request.listingsCheckedAt === null) void watch(null).catch(() => {});
	});

	async function copy() {
		try {
			await navigator.clipboard.writeText(request.expectedValue);
			toast(VALUE_COPIED);
		} catch {
			// The value is on the page to select by hand.
		}
	}
</script>

{#if request.question}
	{const question = $derived(request.question)}
	<div class="@container mt-8">
		<Alert class="border-warning">
			<CircleQuestionMarkIcon aria-hidden="true" />
			<AlertTitle>{QUESTION_TITLE}</AlertTitle>
			<AlertDescription class="grid gap-4">
				<blockquote class="border-l-2 border-line pl-4 wrap-anywhere text-secondary">
					{question.note}
				</blockquote>
				<p>
					<strong class="font-semibold text-secondary">
						{answerBy(formatDeadline(question.answerBy))}
					</strong>
					{QUESTION_CLOSES}
				</p>
				<div>
					<!-- The label wraps: on one line it is wider than the callout on a 320px phone. -->
					<Button class="text-center whitespace-normal" onclick={onanswer}>
						{ANSWER_BY_UPDATING}
					</Button>
				</div>
			</AlertDescription>
		</Alert>
	</div>
{/if}

<Section title={CHECKS_TITLE}>
	<p class="max-w-md text-base text-muted">{CHECKS_TEXT}</p>
	<ul class="mt-4 grid max-w-md border-y border-line" aria-label={CHECKS_TITLE}>
		{#each checks as check (check.name)}
			<li
				class="flex flex-wrap items-start justify-between gap-3 border-t border-line py-3 first:border-t-0"
			>
				<div class="grid">
					<span class="text-base font-semibold text-secondary">{check.name}</span>
					<span class="text-sm text-muted">
						{lastChecked(check.at === null ? null : formatWhen(check.at))}
					</span>
				</div>
				<Badge variant={variant[check.state]}>{CHECK_LABELS[check.state]}</Badge>
			</li>
		{/each}
	</ul>
	<div class="@container mt-8 grid max-w-md gap-4">
		{#if running}
			<Alert role="status">
				<ClockIcon aria-hidden="true" />
				<AlertTitle>{CHECKS_RUNNING}</AlertTitle>
			</Alert>
		{/if}
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		<div>
			<Button
				variant="outline"
				aria-disabled={busy || running}
				aria-busy={busy}
				onclick={checkAgain}
			>
				{#if busy}<Spinner />{/if}
				{CHECK_AGAIN}
			</Button>
		</div>
	</div>
</Section>

<Section title={PUBLISH_TITLE}>
	<p class="max-w-md text-base text-muted">{PUBLISH_TEXT}</p>
	<div class="mt-4 grid max-w-md grid-cols-1 gap-4 wrap-anywhere">
		<div class="grid grid-cols-1 gap-2">
			<span id="publish-value-label" class="text-base font-semibold text-secondary">
				{PUBLISH_VALUE}
			</span>
			<div class="flex items-center gap-2">
				<code
					aria-labelledby="publish-value-label"
					class="min-w-0 flex-1 rounded-lg border border-field bg-surface px-4 py-3 font-mono text-sm break-all text-secondary select-all"
				>
					{request.expectedValue}
				</code>
				<Button type="button" variant="outline" size="icon" aria-label={COPY_VALUE} onclick={copy}>
					<CopyIcon aria-hidden="true" />
				</Button>
			</div>
		</div>
		<div class="grid gap-2">
			<h3 class="text-base font-semibold text-secondary">{DNS_TITLE}</h3>
			<p class="text-base text-muted">
				Named <code class="font-mono text-sm text-secondary">{request.dnsRecordName}</code> in front
				of your website's host. For
				<span class="text-secondary">https://{EXAMPLE_HOST}</span>, that is
				<code class="font-mono text-sm break-all text-secondary">
					{request.dnsRecordName}.{EXAMPLE_HOST}
				</code>.
			</p>
		</div>
		<div class="grid gap-2">
			<h3 class="text-base font-semibold text-secondary">{FILE_TITLE}</h3>
			<p class="text-base text-muted">
				At <code class="font-mono text-sm text-secondary">{request.wellKnownPath}</code>, with the
				value on its own line.
			</p>
		</div>
	</div>
</Section>

<Section title={WITHDRAW_TITLE}>
	<p class="max-w-md text-base wrap-anywhere text-muted">{withdrawText(name)}</p>
	<div class="mt-4">
		<Button variant="destructive" bind:ref={withdrawButton} onclick={() => (withdrawOpen = true)}>
			{WITHDRAW}
		</Button>
	</div>
</Section>

<WithdrawVerificationDialog
	bind:open={withdrawOpen}
	{organizer}
	question={request.question !== null}
	{onwithdrawn}
	{onsettled}
	{onmfarequired}
	onclosed={() => withdrawButton?.focus()}
/>
