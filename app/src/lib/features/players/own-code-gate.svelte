<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { tick, untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		MFA_REQUIRED_MESSAGE,
		type AppErrorKind
	} from '#lib/api/index.js';
	import { checkMfaEnrolled, requestReauth, session } from '#lib/features/auth/index.js';
	import { GENDER_OPTIONS, MONTHS, ROUTES } from '#lib/domain/index.js';
	import type { PlayerCode } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Late, LateProblem } from '#lib/ui/late/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { ESTIMATE_TITLE } from './estimate-copy.js';
	import { gateErrorText } from './gate-error.js';
	import { myCode } from './my-code.svelte.js';
	import type { DetailValues } from './settings.js';
	import type { SignupDetails } from './types.js';

	let {
		children,
		signedOut,
		loading = 'Loading…',
		what,
		error,
		reloadOnOpen = false,
		fallbackClass
	}: {
		/** What to show once the player's own code is known. */
		children: Snippet<[PlayerCode]>;
		/** The line above the Sign in button when nobody is signed in. */
		signedOut: string;
		/** The status line while the code is being found. */
		loading?: string;
		/** What the page shows, such as "your profile", for the error message. Ignored with `error`. */
		what?: string;
		/**
		 * Replaces the default error message. Call `retry` to look for the code again. `kind` says
		 * why it failed: only `network` is about the connection.
		 */
		error?: Snippet<[retry: () => void, kind: AppErrorKind | null]>;
		/**
		 * Ask the backend again each time the gate opens, even when the code is already known.
		 * Without it, the gate asks only when nothing has asked yet, and again after the layout
		 * resets the store for another account. Neither asks while a sign out is pending.
		 */
		reloadOnOpen?: boolean;
		/** Classes for every fallback (loading, signed out, default error), not `children`. */
		fallbackClass?: string;
	} = $props();

	let asked = false;
	$effect(() => {
		// A sign out clears the code first, and must not read it again. After one that is not
		// confirmed the session may still be there, and would answer.
		if (session.signOutPending) return;
		const again = reloadOnOpen && !asked;
		if (!again && (reloadOnOpen || myCode.status !== 'idle')) return;
		asked = true;
		untrack(() => void myCode.load());
	});

	function retry() {
		if (!session.signOutPending) void myCode.load();
	}

	// Whether two-factor is on decides what the two-factor fallback offers: ask when unknown.
	$effect(() => {
		if (myCode.status !== 'mfa-required' || !session.isSignedIn || session.mfaEnrolled !== null) {
			return;
		}
		untrack(() => void checkMfaEnrolled());
	});

	async function enterCode() {
		if (await requestReauth(['code'])) retry();
	}

	/** The details kept from sign-up as the read-only list shows them. */
	function detailRows(details: SignupDetails): { term: string; value: string }[] {
		const month = MONTHS[details.birthMonth - 1]?.label ?? String(details.birthMonth);
		const gender = GENDER_OPTIONS.find((option) => option.value === details.genderDivision);
		const place = [details.city, details.region].filter((part) => part !== '').join(', ');
		return [
			{ term: 'Name', value: `${details.firstName} ${details.lastName}` },
			{ term: 'Birth month and year', value: `${month} ${details.birthYear}` },
			{ term: 'Gender', value: gender?.label ?? details.genderDivision },
			...(place ? [{ term: 'Where you play', value: place }] : []),
			...(details.estimatedRating ? [{ term: ESTIMATE_TITLE, value: details.estimatedRating }] : [])
		];
	}

	/** The details form's starting values: the details kept from sign-up, after Change details. */
	function formValues(details: SignupDetails | null): Partial<DetailValues> {
		if (!details) return {};
		return {
			birth_month: String(details.birthMonth),
			birth_year: String(details.birthYear),
			gender_division: details.genderDivision,
			first_name: details.firstName,
			last_name: details.lastName,
			estimated_rating: details.estimatedRating ?? ''
		};
	}

	// Most players never see the form, so its code loads only for one who may (frontend#863).
	const form = new Late(() => import('./player-details-form.svelte'));
	$effect(() => {
		if (myCode.status === 'needs-details' || myCode.status === 'confirm-details') {
			untrack(() => void form.load());
		}
	});

	let detailsArea = $state<HTMLElement | null>(null);

	/**
	 * Move focus to the details form's first field, once it shows in place of the buttons. When the
	 * form can't load, focus goes to Try again.
	 */
	async function focusForm() {
		await form.load();
		await tick();
		detailsArea?.querySelector<HTMLElement>('select, input, button')?.focus();
	}

	async function confirmDetails() {
		if (myCode.sending) return;
		await myCode.confirmDetails();
		// The details went meanwhile, so the empty form replaced the focused button.
		if (myCode.status === 'needs-details') await focusForm();
	}

	/** Open the filled-in form, and move focus to its first field, since the buttons are gone. */
	async function changeDetails() {
		if (myCode.sending) return;
		myCode.changeDetails();
		await focusForm();
	}
</script>

{#if myCode.status === 'idle' || myCode.status === 'loading'}
	<LoadingState label={loading} variant="page" />
{:else if myCode.status === 'signed-out'}
	<section class={cn(fallbackClass, 'grid justify-items-start gap-3')}>
		<p class="max-w-md text-muted">{signedOut}</p>
		<Button href={resolve(ROUTES.login)}>Sign in</Button>
	</section>
{:else if myCode.status === 'mfa-required'}
	<!-- Not a connection problem: the account needs two-factor, or this session has not passed it. -->
	<section class={cn(fallbackClass, 'grid gap-3')} role="alert">
		<p class="max-w-md text-danger">{MFA_REQUIRED_MESSAGE}</p>
		<div class="flex flex-wrap gap-3">
			{#if session.mfaEnrolled === true}
				<!-- Two-factor is on; only this session has not passed it. The settings page can't help. -->
				<Button onclick={enterCode}>Confirm it's you</Button>
			{:else}
				<Button href={resolve(ROUTES.twoFactor)}>Set up two-factor</Button>
			{/if}
			<Button variant="outline" onclick={retry}>Try again</Button>
		</div>
	</section>
{:else if myCode.status === 'agreements-required'}
	<!-- Not an email or connection problem: the notice above the page asks to accept the update. -->
	<section class={cn(fallbackClass, 'grid gap-3')}>
		<p class="max-w-md text-muted">{AGREEMENTS_REQUIRED_MESSAGE}</p>
	</section>
{:else if myCode.status === 'error'}
	{#if error}
		{@render error(retry, myCode.errorKind)}
	{:else}
		<section class={cn(fallbackClass, 'grid gap-3')} role="alert">
			<p class="max-w-md text-danger">{gateErrorText(myCode.errorKind, what)}</p>
			<div>
				<Button variant="outline" onclick={retry}>Try again</Button>
			</div>
		</section>
	{/if}
{:else if myCode.status === 'confirm-details' && myCode.signupDetails}
	<!-- Verifying made no player from these, most often because the password changed first, so
		they may be a stranger's: the player checks them before they become set-once details
		(backend ADR 0094). -->
	<Section title="Check your details" headingId="confirm-details-heading" class={fallbackClass}>
		<div class="grid gap-8">
			<p class="max-w-md text-muted">
				You gave these details when you signed up. Check that they are yours before we create your
				player profile. We ask when, for example, your password changed before you confirmed your
				email. You can't change your name, birth month and year or gender later.
			</p>
			<dl class="grid max-w-md gap-4">
				{#each detailRows(myCode.signupDetails) as row (row.term)}
					<div class="grid gap-1">
						<dt class="text-sm text-muted">{row.term}</dt>
						<dd class="text-base break-words">{row.value}</dd>
					</div>
				{/each}
			</dl>
			<div class="grid max-w-md gap-4">
				<div class="flex flex-wrap gap-3">
					<!-- Busy from the store, so every view of the gate agrees while a send is in flight. -->
					<Button
						onclick={confirmDetails}
						aria-disabled={myCode.sending}
						aria-busy={myCode.sending}
					>
						{#if myCode.sending}<Spinner />{/if}
						{myCode.sending ? 'Saving…' : 'These are my details'}
					</Button>
					<Button variant="outline" onclick={changeDetails} aria-disabled={myCode.sending}>
						Change details
					</Button>
				</div>
				{#if myCode.detailProblem}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{myCode.detailProblem}</AlertTitle>
					</Alert>
				{/if}
			</div>
		</div>
	</Section>
{:else if myCode.status === 'needs-details'}
	<Section title="Finish your player profile" headingId="details-heading" class={fallbackClass}>
		<div bind:this={detailsArea} class="grid gap-8">
			<p class="max-w-md text-muted">
				{#if myCode.signupDetails}
					Correct anything that isn't yours. You can't change these details later.
				{:else}
					We need your first and last name, birth month and year and gender to create your player
					profile.
				{/if}
			</p>
			{#if form.current}
				<form.current
					initial={formValues(myCode.signupDetails)}
					sending={myCode.sending}
					errors={myCode.detailErrors}
					problem={myCode.detailProblem}
					onsubmit={(body) => myCode.submitDetails(body)}
				/>
			{:else if form.failed}
				<LateProblem late={form} title="The form didn't load." />
			{:else}
				<LoadingState label="Loading the form…" />
			{/if}
		</div>
	</Section>
{:else if myCode.status === 'refused'}
	<section class={cn(fallbackClass, 'grid gap-4')}>
		<p class="max-w-md text-muted">We can't create a player profile with these details.</p>
	</section>
{:else if myCode.status === 'unverified'}
	<section class={cn(fallbackClass, 'grid justify-items-start gap-4')}>
		<p class="max-w-md text-muted">
			Your email address is not verified yet. Open the link in the email we sent you, then try
			again.
		</p>
		<Button variant="outline" onclick={retry}>Try again</Button>
	</section>
{:else if myCode.code}
	{@render children(myCode.code)}
{/if}
