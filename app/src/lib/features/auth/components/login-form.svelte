<script lang="ts">
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import MailIcon from '@lucide/svelte/icons/mail';
	import { ROUTES, loginSchema } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { INVITE_IN_EMAIL, PASSKEY_SIGN_IN_LIMIT, isThrottled, lockoutMessage } from '../forms.js';
	import { createAuthForm } from '../form.svelte.js';
	import { session } from '../session.svelte.js';
	import type { AppError } from '#lib/api/index.js';
	import type { FormProblem } from '../form.svelte.js';
	import { login, loginWithPasskey } from '../services.js';
	import { passkeysSupported } from '../webauthn.js';
	import MfaCodeForm from './mfa-code-form.svelte';
	import PasskeyButton from './passkey-button.svelte';
	import ProviderButtons from './provider-buttons.svelte';
	import SessionCheck from './session-check.svelte';

	let {
		onsuccess,
		signupHref = resolve(ROUTES.signup),
		invited = false,
		next = null
	}: {
		/** Called once the player is signed in. The page decides where they go next. */
		onsuccess: () => void;
		/** Where Create account goes. The page adds `next` on the way to linking, an invite or a profile. */
		signupHref?: string;
		/** The player is on the way to an organizer's or a club's invite. */
		invited?: boolean;
		/** Where the player was going, for a sign-in with a provider: `next` in the address. */
		next?: string | null;
	} = $props();

	let email = $state('');
	let password = $state('');
	const form = createAuthForm('login', ['email', 'password']);
	// Sign-in attempts in a row for one address that ended waiting on the email link. Not stored.
	let verifyAttempts = $state(0);
	/** The address of those attempts, in canonical form. */
	let verifyEmail = $state<string | null>(null);
	/** Goes up on every attempt that ends pending, so the notice is drawn again each time. */
	let verifyDraw = $state(0);
	let verifyAlert = $state<HTMLElement | null>(null);
	/**
	 * While a sign-in is waiting: whether the notice was showing when it started, and the address
	 * it named. The store changes before `login` resolves, and the notice must not say a link went
	 * out until the attempt has ended.
	 */
	let waiting = $state<{ shown: boolean; email: string | null } | null>(null);
	const noticeShown = $derived(waiting ? waiting.shown : session.status === 'pending_verification');
	const noticeEmail = $derived(
		waiting ? waiting.email : verifyAttempts > 0 ? verifyEmail : session.email
	);

	/** Passkeys show only where this browser can use them. */
	const passkeys = passkeysSupported();
	/** The passkey is running: the password sign-in waits (review C9). */
	let passkeyBusy = $state(false);
	/** The player is leaving for a provider: the other ways wait. */
	let providerBusy = $state(false);

	/** Sign in with a passkey alone. A sign-in still waiting on the email link shows the notice. */
	async function signInWithPasskey() {
		resetVerify();
		form.problem = null;
		const state = await loginWithPasskey();
		if (state.status === 'signed_in') onsuccess();
	}

	function passkeyProblem(error: AppError): FormProblem {
		if (error.code === 'incorrect_code') {
			return { title: "That passkey didn't work.", detail: error.message };
		}
		// A per-network limit on passkey sign-ins, not the password lockout: a reset would not
		// clear it, and would remove every passkey (review C4).
		if (isThrottled(error)) return PASSKEY_SIGN_IN_LIMIT;
		return { title: "We couldn't sign you in.", detail: error.message };
	}

	function resetVerify() {
		verifyAttempts = 0;
		verifyEmail = null;
	}

	function submit(event: SubmitEvent) {
		// One sign-in at a time: none with the password while another way is out.
		if (passkeyBusy || providerBusy) {
			event.preventDefault();
			return;
		}
		return form.submit(event, {
			parse: () => {
				const parsed = loginSchema.safeParse({ email, password });
				// A submit that fails the form check ends the run of attempts too.
				if (!parsed.success) resetVerify();
				return parsed;
			},
			run: async (data) => {
				const focusAtSubmit = document.activeElement;
				waiting = { shown: noticeShown, email: noticeEmail };
				let state: Awaited<ReturnType<typeof login>>;
				try {
					state = await login(data);
				} catch (error) {
					waiting = null;
					throw error;
				}
				// Every change below happens in one step, so the notice is drawn once, already new.
				waiting = null;
				if (state.status !== 'pending_verification') {
					resetVerify();
					if (state.status === 'signed_in') onsuccess();
					// Two-factor: the store now says so, and the code step shows.
					return;
				}
				// Draw the notice again, so every attempt shows something happened.
				verifyAttempts = verifyEmail === data.email ? verifyAttempts + 1 : 1;
				verifyEmail = data.email;
				verifyDraw += 1;
				await tick();
				// Move focus to it, unless the player moved focus somewhere else while it waited.
				const now = document.activeElement;
				if (now === focusAtSubmit || now === null || now === document.body) verifyAlert?.focus();
			},
			onError: (error, fields) => {
				resetVerify();
				if (error.code === 'email_password_mismatch') {
					form.problem = {
						title: "That email and password don't match.",
						detail: 'Check both and try again, or reset your password.'
					};
				} else if (isThrottled(error)) {
					// Too many tries (a 429, or the older 400 lockout): sign-in is paused for the address.
					// A reset clears it, so offer one.
					form.problem = {
						...lockoutMessage(error),
						link: { label: 'Reset your password', href: resolve(ROUTES.passwordReset) }
					};
				} else if (fields.email || fields.password) {
					form.showFields(fields);
				} else {
					// No field to mark, so say what happened to the sign-in as a whole.
					form.problem = { title: "We couldn't sign you in.", detail: error.message };
				}
			}
		});
	}
</script>

{#snippet address()}
	{#if noticeEmail}
		<strong class="font-semibold wrap-anywhere">{noticeEmail}</strong>
	{:else}
		your email address
	{/if}
{/snippet}

{#if session.status === 'pending_mfa'}
	<!-- The password was right and the account has two-factor: the code comes next. -->
	<MfaCodeForm {onsuccess} />
{:else if session.isSignedIn}
	<!--
		The page still reads the account and opens the next page. Without this, the sign-in card came
		back after the two-factor step, as if the sign-in had failed (frontend#957).
	-->
	<LoadingState label="Signing you in…" variant="page" />
{:else}
	<Card aria-labelledby="login-title">
		<CardHeader>
			<CardTitle level="h1" id="login-title">Sign in</CardTitle>
			<CardDescription>Sign in to record matches and see your history.</CardDescription>
		</CardHeader>
		<form method="post" onsubmit={submit} novalidate class="grid gap-8">
			<CardContent>
				<!-- When the session could not be read, say so instead of a bare form that looks signed out. -->
				<SessionCheck onsignedin={onsuccess} />
				{#if noticeShown}
					<!--
						A sign-up is waiting on its link. The form stays, for a player with another account.
						Keyed on the attempts, so each one draws the notice again for focus to land on.
					-->
					{#key verifyDraw}
						<Alert
							bind:ref={verifyAlert}
							tabindex={-1}
							class="animate-fade-in"
							aria-labelledby="login-verify-title"
							aria-describedby="login-verify-detail"
						>
							<MailIcon aria-hidden="true" />
							<AlertTitle id="login-verify-title">
								{#if verifyAttempts === 0}
									Check your email
								{:else if verifyAttempts === 1}
									Your email isn't verified yet
								{:else}
									Your email still isn't verified
								{/if}
							</AlertTitle>
							<AlertDescription id="login-verify-detail" class="grid gap-2">
								{#if verifyAttempts === 0}
									<p>
										We sent a link to {@render address()}. Open it to verify your email, then sign
										in below. Signing in again the same way sends a new link, at most once every 3
										minutes. Check your spam folder too.
									</p>
								{:else}
									<p>
										Your password is right, but you need to verify {@render address()} before you can
										sign in.
									</p>
									<p>
										Signing in emails you a new link, at most once every 3 minutes. If you tried in
										the last few minutes, use the link from then, and wait 3 minutes before you try
										again.
									</p>
									<p>
										Not in your inbox? Check your spam folder. Open the link, then sign in again
										here. Opening it doesn't sign you in.
									</p>
								{/if}
								{#if invited}<p>{INVITE_IN_EMAIL}</p>{/if}
							</AlertDescription>
						</Alert>
					{/key}
				{/if}
				{#if session.mfaTimedOut}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>That took too long. Sign in again.</AlertTitle>
						<AlertDescription>Your sign-in waited too long for its code.</AlertDescription>
					</Alert>
				{/if}
				{#if session.expired}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>You were signed out.</AlertTitle>
						<AlertDescription>Your session ended. Sign in again to continue.</AlertDescription>
					</Alert>
				{/if}
				{#if session.accountDeleted === 'deleted'}
					<Alert>
						<CircleCheckIcon aria-hidden="true" />
						<AlertTitle>Your account was deleted.</AlertTitle>
						<AlertDescription>
							You can sign up again with the same email address as a new player.
						</AlertDescription>
					</Alert>
				{:else if session.accountDeleted === 'maybe'}
					<Alert>
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>Your account may have been deleted.</AlertTitle>
						<AlertDescription>
							We couldn't confirm it before you were signed out. Sign in to check: if your account
							is gone, sign-in won't work.
						</AlertDescription>
					</Alert>
				{/if}
				{#if passkeys}
					<PasskeyButton
						id="login-passkey"
						label="Sign in with a passkey"
						run={signInWithPasskey}
						problemOf={passkeyProblem}
						or
						bind:busy={passkeyBusy}
						blocked={form.busy || providerBusy}
					/>
				{/if}
				<TextField
					id="login-email"
					name="email"
					label="Email"
					type="email"
					autocomplete="email"
					bind:value={email}
					error={form.errors.email}
				/>
				<div class="grid gap-2">
					<TextField
						id="login-password"
						name="password"
						label="Password"
						type="password"
						reveal
						autocomplete="current-password"
						bind:value={password}
						error={form.errors.password}
					/>
					<Button
						variant="link"
						href={resolve(ROUTES.passwordReset)}
						class="min-h-10 justify-self-start px-0 text-left text-sm whitespace-normal"
					>
						Forgot your password?
					</Button>
				</div>
			</CardContent>
			<CardFooter>
				<Button
					type="submit"
					aria-disabled={form.busy || passkeyBusy || providerBusy}
					aria-busy={form.busy}
					class="w-full"
				>
					{#if form.busy}<Spinner />{/if}
					{form.busy ? 'Signing in…' : 'Sign in'}
				</Button>
				<!-- Below the button, so an error doesn't push the form down and move the button. -->
				{#if form.problem}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{form.problem.title}</AlertTitle>
						{#if form.problem.detail}
							<AlertDescription>{form.problem.detail}</AlertDescription>
						{/if}
						{#if form.problem.link}
							<AlertAction>
								<Button variant="link" href={form.problem.link.href} class="min-h-10 px-0 text-sm">
									{form.problem.link.label}
								</Button>
							</AlertAction>
						{/if}
					</Alert>
				{/if}
				<ProviderButtons {next} bind:busy={providerBusy} blocked={form.busy || passkeyBusy} />
				<p class="flex flex-wrap items-center gap-x-1 text-sm text-muted">
					New to OPEN?
					<Button variant="link" href={signupHref} class="min-h-10 px-0 text-sm">
						Create account
					</Button>
				</p>
			</CardFooter>
		</form>
	</Card>
{/if}
