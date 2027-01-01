<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { organizerTrail } from '../trail.js';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleQuestionMarkIcon from '@lucide/svelte/icons/circle-question-mark';
	import { AGREEMENTS_REQUIRED_MESSAGE, isAppError, MFA_REQUIRED } from '#lib/api/index.js';
	import { failedOnHold, session } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		AccountChanged,
		getVerificationRequest,
		membershipFor,
		type VerificationRequest
	} from '../services.js';
	import { CLOSE_ORGANIZER, closeOffer } from '../close-copy.js';
	import { isClosing } from '../closes-out.svelte.js';
	import {
		ANSWER_SENT,
		ANSWER_TITLE,
		APPLY_TITLE,
		BACK_TO_REQUEST,
		LOADING_REQUEST,
		NOT_AN_ADMIN,
		QUESTION_TITLE,
		REQUEST_LOAD_ERROR,
		REQUEST_SENT,
		REQUEST_TITLE,
		TRY_AGAIN,
		TWO_FACTOR_TEXT,
		TWO_FACTOR_TITLE,
		WAITING_FOR_REVIEW,
		WITHDRAWN,
		answerBy,
		sentOn
	} from '../verification-copy.js';
	import { formatDay, formatDeadline } from '../verification-format.js';
	import CloseOrganizerDialog from './close-organizer-dialog.svelte';
	import VerificationForm from './verification-form.svelte';
	import VerificationRequestView from './verification-request.svelte';
	import TwoFactorNeeded from './two-factor-needed.svelte';

	/**
	 * The verification page, `/organizer/verification/{code}`: the application form when no request
	 * is open, otherwise the request, its checks and a moderator's question, with the form again
	 * to answer it. Display only: the backend decides who may apply or answer, and every limit.
	 */
	let { code }: { code: string } = $props();

	type View =
		| { kind: 'loading' }
		| { kind: 'form' }
		| { kind: 'request'; request: VerificationRequest }
		| { kind: 'two-factor' }
		| { kind: 'error'; code: string | null };
	let view = $state<View>({ kind: 'loading' });
	let answering = $state(false);
	/**
	 * The request was withdrawn on this visit, so the form offers to close the organizer too. Until a
	 * request is open again, or the organizer or the account changes.
	 */
	let offersClose = $state(false);
	let closeOpen = $state(false);
	let closeButton = $state<HTMLElement | null>(null);
	let run = 0;
	onDestroy(() => run++);

	const membership = $derived(membershipFor(code));
	const name = $derived(membership?.name ?? code);
	const admin = $derived(membership?.role === 'admin');
	const account = $derived(session.status === 'signed_in' ? session.email : null);
	const noTwoFactor = $derived(session.mfaEnrolled === false);

	async function load() {
		const mine = ++run;
		view = { kind: 'loading' };
		try {
			const request = await getVerificationRequest(code);
			if (mine !== run) return;
			if (request) offersClose = false;
			view = request ? { kind: 'request', request } : { kind: 'form' };
		} catch (error) {
			if (mine !== run) return;
			if (error instanceof AccountChanged) view = { kind: 'loading' };
			else if (isAppError(error) && error.status === 403 && error.code === MFA_REQUIRED) {
				view = { kind: 'two-factor' };
			} else view = { kind: 'error', code: isAppError(error) ? error.code : null };
		}
	}

	// The request belongs to the admin account signed in now: a new address, another account, a
	// sign-out or a change of role clears it. An admin known to have no two-factor gets the prompt
	// and no read, since the backend would answer 403 `mfa_required`. The read runs untracked.
	let shownFor: string | null = null;
	$effect(() => {
		const key = account !== null && admin ? `${account}|${code}|${noTwoFactor}` : null;
		untrack(() => {
			if (key !== null && key === shownFor) return;
			shownFor = key;
			answering = false;
			offersClose = false;
			closeOpen = false;
			if (key === null) {
				run++;
				view = { kind: 'loading' };
			} else if (noTwoFactor) {
				run++;
				view = { kind: 'two-factor' };
			} else void load();
		});
	});

	let heading = $state<HTMLElement | null>(null);
	async function showHeading() {
		await tick();
		heading?.focus();
	}

	async function sent(outcome: { request: VerificationRequest | null }) {
		answering = false;
		if (outcome.request) {
			toast(ANSWER_SENT);
			view = { kind: 'request', request: outcome.request };
		} else {
			offersClose = false;
			toast(REQUEST_SENT);
			await load();
		}
		await showHeading();
	}

	async function withdrawn() {
		offersClose = true;
		toast(WITHDRAWN);
		await load();
		await showHeading();
	}

	async function seeRequest() {
		answering = false;
		await load();
		await showHeading();
	}

	const title = $derived(
		answering ? ANSWER_TITLE : view.kind === 'request' ? REQUEST_TITLE : APPLY_TITLE
	);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Trail items={organizerTrail({ label: title })} />

{#if answering}
	<Button
		variant="link"
		class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
		onclick={() => (answering = false)}
	>
		<ArrowLeftIcon class="size-4" aria-hidden="true" />{BACK_TO_REQUEST}
	</Button>
{/if}

<div class="pt-4">
	<h1 class="page-title outline-none" tabindex="-1" bind:this={heading}>{title}</h1>
	<div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-muted">
		<span class="min-w-0 wrap-anywhere">{name}</span>
		{#if view.kind === 'request' && !answering}
			<!-- It wraps, because at 200% text it is wider than a 320px phone. -->
			<Badge variant="pending" class="h-auto max-w-full shrink whitespace-normal">
				{WAITING_FOR_REVIEW}
			</Badge>
		{/if}
	</div>
</div>

{#if !membership}
	<LoadingState label={LOADING_REQUEST} variant="page" />
{:else if !admin}
	<p class="mt-8 max-w-md text-muted">{NOT_AN_ADMIN}</p>
{:else if view.kind === 'loading'}
	<LoadingState label={LOADING_REQUEST} variant="page" />
{:else if view.kind === 'two-factor'}
	<TwoFactorNeeded title={TWO_FACTOR_TITLE} text={TWO_FACTOR_TEXT} class="mt-8 max-w-md" />
{:else if view.kind === 'error'}
	<div class="@container mt-8">
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{REQUEST_LOAD_ERROR}</AlertTitle>
			{#if failedOnHold(null, view.code)}
				<AlertDescription>{AGREEMENTS_REQUIRED_MESSAGE}</AlertDescription>
			{/if}
			<AlertAction>
				<Button variant="outline" size="sm" onclick={load}>{TRY_AGAIN}</Button>
			</AlertAction>
		</Alert>
	</div>
{:else if view.kind === 'form'}
	<!-- Display only: the backend also refuses one with an Event or a platform. -->
	{#if offersClose && !membership.verified && !membership.verification_requested}
		<div class="mt-8 grid max-w-md gap-4">
			<p class="text-base wrap-anywhere text-muted">{closeOffer(name)}</p>
			<div>
				<Button
					variant="outline"
					bind:ref={closeButton}
					aria-disabled={isClosing(membership.organizer)}
					onclick={() => (closeOpen = !isClosing(membership.organizer))}
				>
					{CLOSE_ORGANIZER}
				</Button>
			</div>
		</div>
	{/if}
	{#key `${code}|apply`}
		<VerificationForm
			organizer={code}
			{name}
			mode="apply"
			onsent={sent}
			onseerequest={seeRequest}
		/>
	{/key}
{:else if answering && view.request.question}
	{const question = $derived(view.request.question)}
	<div class="@container mt-8">
		<Alert class="border-warning">
			<CircleQuestionMarkIcon aria-hidden="true" />
			<AlertTitle>{answerBy(formatDeadline(question.answerBy))}</AlertTitle>
			<AlertDescription>
				<span class="sr-only">{QUESTION_TITLE}: </span>
				<blockquote class="border-l-2 border-line pl-4 wrap-anywhere text-secondary">
					{question.note}
				</blockquote>
			</AlertDescription>
		</Alert>
	</div>
	{#key `${code}|answer`}
		<VerificationForm
			organizer={code}
			{name}
			mode="answer"
			from={view.request.form}
			onsent={sent}
			oncancel={() => (answering = false)}
			onseerequest={seeRequest}
		/>
	{/key}
{:else}
	{const request = $derived(view.request)}
	<p class="mt-4 max-w-md text-base text-muted">{sentOn(formatDay(request.createdAt))}</p>
	<VerificationRequestView
		organizer={code}
		{name}
		{request}
		onupdate={(next) => (view = { kind: 'request', request: next })}
		onanswer={() => (answering = true)}
		onwithdrawn={withdrawn}
		onsettled={seeRequest}
		onmfarequired={() => (view = { kind: 'two-factor' })}
	/>
{/if}

{#key `${account}|${code}`}
	<CloseOrganizerDialog
		bind:open={closeOpen}
		{membership}
		onclosed={() => (closeButton?.isConnected ? closeButton : heading)?.focus()}
		onseerequest={seeRequest}
	/>
{/key}
