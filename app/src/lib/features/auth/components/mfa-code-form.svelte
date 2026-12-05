<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import type { AppError } from '#lib/api/index.js';
	import { failedTriesMessage, isThrottled, parseMfaCode, type CodeKind } from '../forms.js';
	import { createAuthForm, type FormProblem } from '../form.svelte.js';
	import { session } from '../session.svelte.js';
	import { authenticateMfa, authenticateWithPasskey, cancelMfa } from '../services.js';
	import { passkeysSupported } from '../webauthn.js';
	import MfaCodeField from './mfa-code-field.svelte';
	import PasskeyButton from './passkey-button.svelte';

	/** Called once the player is signed in. The page decides where they go next. */
	let { onsuccess }: { onsuccess: () => void } = $props();

	// Offer only what the flow lists: a passkey account has no app code (backend ADR 0056).
	const offersTotp = session.mfaTypes.includes('totp');
	const offersRecovery = session.mfaTypes.includes('recovery_codes');
	const offersPasskey = session.mfaTypes.includes('webauthn') && passkeysSupported();
	const offersCode = offersTotp || offersRecovery;

	let code = $state('');
	let kind = $state<CodeKind>(offersTotp ? 'totp' : 'recovery');
	let leaving = $state(false);
	/** The passkey is running. One action at a time: passkey, code or Start over (review C9). */
	let passkeyBusy = $state(false);
	const form = createAuthForm('mfa', ['code']);

	async function usePasskey() {
		if (leaving || form.busy) return;
		form.problem = null;
		const state = await authenticateWithPasskey();
		if (state.status === 'signed_in') onsuccess();
	}

	function passkeyProblem(error: AppError): FormProblem {
		if (error.code === 'incorrect_code') {
			return { title: "That passkey didn't work.", detail: error.message };
		}
		if (isThrottled(error)) return failedTriesMessage(error);
		return { title: "We couldn't check your passkey.", detail: error.message };
	}

	function toggle() {
		kind = kind === 'totp' ? 'recovery' : 'totp';
		code = '';
		form.showFields({});
	}

	function submit(event: SubmitEvent) {
		// One action at a time: no code check while starting over or using the passkey.
		if (leaving || passkeyBusy) {
			event.preventDefault();
			return;
		}
		return form.submit(event, {
			parse: () => parseMfaCode(code, kind),
			run: async (data) => {
				const state = await authenticateMfa(data.code);
				if (state.status === 'signed_in') onsuccess();
			},
			onError: (error, fields) => {
				if (fields.code) form.showFields(fields);
				else if (isThrottled(error)) form.problem = failedTriesMessage(error);
				else form.problem = { title: "We couldn't check your code.", detail: error.message };
			}
		});
	}

	async function startOver() {
		// One action at a time: no start over while a code or the passkey is being checked.
		if (leaving || form.busy || passkeyBusy) return;
		leaving = true;
		try {
			await cancelMfa();
		} catch {
			// The store is signed out either way, so the password form shows.
		} finally {
			leaving = false;
		}
	}
</script>

<Card aria-labelledby="mfa-title">
	<CardHeader>
		<CardTitle level="h1" id="mfa-title">
			{offersPasskey ? "Confirm it's you" : 'Enter your code'}
		</CardTitle>
		<CardDescription>
			{#if !offersCode && !offersPasskey}
				This browser can't use your passkey. Sign in on a device that can, or start over.
			{:else if offersPasskey && !offersCode}
				Use your passkey to finish signing in.
			{:else if offersPasskey}
				Use your passkey, or enter a code.
			{:else if kind === 'totp'}
				Open your authenticator app and enter the 6-digit code for OPEN.
			{:else}
				Enter one of the recovery codes you saved. Each one works once.
			{/if}
		</CardDescription>
	</CardHeader>
	<form method="post" onsubmit={submit} novalidate class="grid gap-8">
		{#if offersPasskey || offersCode}
			<CardContent>
				{#if offersPasskey}
					<PasskeyButton
						id="mfa-passkey"
						run={usePasskey}
						problemOf={passkeyProblem}
						or={offersCode}
						bind:busy={passkeyBusy}
						blocked={leaving || form.busy}
					/>
				{/if}
				{#if offersCode}
					<div class="grid gap-2">
						<MfaCodeField id="mfa-code" {kind} bind:value={code} error={form.errors.code} />
						{#if offersTotp && offersRecovery}
							<Button
								variant="link"
								onclick={toggle}
								class="min-h-10 justify-self-start px-0 text-sm"
							>
								{kind === 'totp' ? 'Use a recovery code' : 'Use your authenticator app'}
							</Button>
						{/if}
					</div>
				{/if}
			</CardContent>
		{/if}
		<CardFooter>
			{#if offersCode}
				<Button
					type="submit"
					aria-disabled={form.busy || passkeyBusy}
					aria-busy={form.busy}
					class="w-full"
				>
					{#if form.busy}<Spinner />{/if}
					{form.busy ? 'Checking…' : 'Continue'}
				</Button>
			{/if}
			{#if form.problem}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{form.problem.title}</AlertTitle>
					{#if form.problem.detail}
						<AlertDescription>{form.problem.detail}</AlertDescription>
					{/if}
				</Alert>
			{/if}
			<Button
				variant="link"
				onclick={startOver}
				aria-disabled={leaving || passkeyBusy}
				class="min-h-10 justify-self-start px-0 text-sm"
			>
				Start over
			</Button>
		</CardFooter>
	</form>
</Card>
