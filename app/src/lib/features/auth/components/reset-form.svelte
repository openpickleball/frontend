<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { onMount } from 'svelte';
	import { PASSWORD_MIN_LENGTH, ROUTES, passwordResetSchema } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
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
	import { isThrottled } from '../forms.js';
	import { createAuthForm } from '../form.svelte.js';
	import { passwordRuleMessage } from '../password-rules.js';
	import { offeredProviders } from '../provider-sign-in.js';
	import { checkResetKey, resetPassword } from '../services.js';
	import SignOutButton from './sign-out-button.svelte';

	/** The key from the link in the email. */
	let { key }: { key: string } = $props();

	/** `checking` while we ask whether the link still works. `form` is the normal state. */
	let step = $state<'checking' | 'form' | 'invalid' | 'done'>('checking');
	/** Changed, and another account is still signed in in this browser. */
	let otherAccount = $state(false);
	let password = $state('');
	const form = createAuthForm('newpw', ['password']);
	let heading = $state<HTMLElement | null>(null);

	/**
	 * The providers OPEN offers now, as "Google or Facebook", or empty. It says nothing about this
	 * account: the page doesn't know what the reset disconnects.
	 */
	let providers = $state('');
	const either = new Intl.ListFormat('en', { type: 'disjunction' });

	function show(next: typeof step) {
		step = next;
		queueMicrotask(() => heading?.focus());
	}

	onMount(async () => {
		try {
			step = (await checkResetKey(key)) ? 'form' : 'invalid';
		} catch {
			// Can't tell (no network, say). Show the form, and let the submit report the problem.
			step = 'form';
		}
	});

	// On its own, so the form never waits for it. When it fails, the line about it is left out.
	onMount(() => {
		offeredProviders().then(
			(offered) => (providers = either.format(offered.map(({ name }) => name))),
			() => undefined
		);
	});

	function submit(event: SubmitEvent) {
		return form.submit(event, {
			parse: () => passwordResetSchema.safeParse({ key, password }),
			// A bad key shows the "link doesn't work" view, not a field.
			onInvalid: (messages) => {
				if (!messages.key) return false;
				show('invalid');
				return true;
			},
			run: async (data) => {
				otherAccount = (await resetPassword(data.key, data.password)) === 'signed_in';
				show('done');
			},
			onError: (error, fields) => {
				if (!isThrottled(error) && fields.key && !fields.password) {
					show('invalid');
				} else if (!isThrottled(error) && fields.password) {
					form.showFields({ ...fields, password: passwordRuleMessage(error) ?? fields.password });
				} else {
					form.problem = { title: error.message };
				}
			}
		});
	}

	// The title follows the heading, so the tab and the history entry name the view.
	const title = $derived(
		{
			checking: 'Choose a new password',
			form: 'Choose a new password',
			done: 'Password changed',
			invalid: "This link doesn't work anymore"
		}[step]
	);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Card aria-labelledby="newpw-title">
	{#if step === 'checking'}
		<CardHeader>
			<CardTitle level="h1" id="newpw-title">Choose a new password</CardTitle>
		</CardHeader>
		<CardContent>
			<LoadingState label="Checking your link…" variant="page" />
		</CardContent>
	{:else if step === 'form'}
		<CardHeader>
			<CardTitle level="h1" id="newpw-title">Choose a new password</CardTitle>
			<CardDescription>Pick one you don't use anywhere else.</CardDescription>
		</CardHeader>
		<form method="post" onsubmit={submit} novalidate class="grid gap-8">
			<CardContent>
				<TextField
					id="newpw-password"
					name="password"
					label="New password"
					type="password"
					reveal
					autocomplete="new-password"
					hint="At least {PASSWORD_MIN_LENGTH} characters. Avoid one you use somewhere else."
					bind:value={password}
					error={form.errors.password}
				/>
				<!-- The same for every account, so it says nothing about this one. -->
				<p class="text-sm text-muted">
					Saving it signs you out on every device and removes any passkeys you added.
				</p>
				{#if providers}
					<p class="text-sm text-muted">
						It may also disconnect accounts you connected to sign in with. You can connect them
						again after.
					</p>
				{/if}
			</CardContent>
			<CardFooter>
				<Button
					type="submit"
					aria-disabled={form.busy}
					aria-busy={form.busy}
					class="w-full whitespace-normal"
				>
					{#if form.busy}<Spinner />{/if}
					{form.busy ? 'Saving…' : 'Save new password'}
				</Button>
				<!-- Below the button, so an error doesn't push the form down and move the button. -->
				{#if form.problem}
					<Alert variant="destructive">
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{form.problem.title}</AlertTitle>
					</Alert>
				{/if}
			</CardFooter>
		</form>
	{:else if step === 'done'}
		<CardHeader>
			<CardTitle level="h1" id="newpw-title" bind:ref={heading} tabindex={-1} class="outline-none">
				Password changed
			</CardTitle>
			<CardDescription>
				{#if otherAccount}
					Another account is signed in on this device. Sign out, then sign in with your new
					password.
				{:else}
					Sign in with your new password.
				{/if}
			</CardDescription>
		</CardHeader>
		<CardContent>
			<p class="text-sm text-muted">
				{otherAccount ? 'Your account is' : "You're"} signed out on every device, and any passkeys you
				added are gone. You can add them again once you sign in.
			</p>
			{#if providers}
				<p class="text-sm text-muted">
					Do you also sign in with {providers}? Sign in with your new password first. If {providers} is
					no longer connected, you can connect it again in Password and security.
				</p>
			{/if}
			<!-- A reset never verifies the email. Same text for every account, so it reveals nothing. -->
			<p class="text-sm text-muted">
				Haven't verified your email yet? A new password doesn't verify it. When you sign in, we'll
				ask you to open the link we email you first.
			</p>
		</CardContent>
		<CardFooter>
			{#if otherAccount}
				<SignOutButton from={() => page.url} class="min-h-11 w-full" />
			{:else}
				<Button href={resolve(ROUTES.login)} class="w-full text-center whitespace-normal">
					Sign in
				</Button>
			{/if}
		</CardFooter>
	{:else}
		<CardHeader>
			<CardTitle level="h1" id="newpw-title" bind:ref={heading} tabindex={-1} class="outline-none">
				This link doesn't work anymore
			</CardTitle>
			<CardDescription>
				It may have expired or been used already. You can ask for a new one.
			</CardDescription>
		</CardHeader>
		<CardFooter>
			<Button href={resolve(ROUTES.passwordReset)} class="w-full text-center whitespace-normal">
				Send a new link
			</Button>
		</CardFooter>
	{/if}
</Card>
