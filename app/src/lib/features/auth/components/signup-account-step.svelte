<script lang="ts">
	import { PASSWORD_MIN_LENGTH } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { MATCHES_ARE_PERMANENT } from '../forms.js';
	import ProviderButtons from './provider-buttons.svelte';
	import type { SignupValues } from './signup-details-step.svelte';

	let {
		values = $bindable(),
		errors,
		busy,
		loginHref,
		next,
		oncontinue
	}: {
		values: SignupValues;
		/** A message per field name. */
		errors: Record<string, string>;
		/** The password check is waiting for the backend. */
		busy: boolean;
		/** Where Sign in goes. */
		loginHref: string;
		/** Where the player was going, for a sign-in with a provider. */
		next: string | null;
		/** The form was sent: check these fields and move on. */
		oncontinue: (event: SubmitEvent) => void;
	} = $props();

	/** The player is leaving for a provider: the form waits. */
	let providerBusy = $state(false);

	function submit(event: SubmitEvent) {
		if (providerBusy) return event.preventDefault();
		oncontinue(event);
	}
</script>

<!-- Screen 1 of sign-up: the account. Only the password check is sent from here. -->
<CardHeader>
	<div class="grid gap-1">
		<p class="text-sm text-muted">Step 1 of 2</p>
		<CardTitle level="h1" id="signup-title" tabindex={-1} class="outline-none">
			Create account
		</CardTitle>
	</div>
	<CardDescription>It's free. We'll send you a link to verify your email.</CardDescription>
	<CardDescription>{MATCHES_ARE_PERMANENT}</CardDescription>
</CardHeader>
<form method="post" onsubmit={submit} novalidate class="grid gap-8">
	<CardContent>
		<TextField
			id="signup-email"
			name="email"
			label="Email"
			type="email"
			autocomplete="email"
			placeholder="you@example.com"
			bind:value={values.email}
			error={errors.email}
		/>
		<TextField
			id="signup-password"
			name="password"
			label="Password"
			type="password"
			reveal
			autocomplete="new-password"
			hint="At least {PASSWORD_MIN_LENGTH} characters. Avoid one you use somewhere else."
			bind:value={values.password}
			error={errors.password}
		/>
		<TextField
			id="signup-password_confirm"
			name="password_confirm"
			label="Confirm password"
			type="password"
			reveal
			autocomplete="new-password"
			bind:value={values.password_confirm}
			error={errors.password_confirm}
		/>
	</CardContent>
	<CardFooter>
		<Button type="submit" aria-disabled={busy || providerBusy} aria-busy={busy} class="w-full">
			{#if busy}<Spinner />{/if}
			{busy ? 'Checking…' : 'Continue'}
		</Button>
		<ProviderButtons {next} bind:busy={providerBusy} blocked={busy} />
		<p class="flex flex-wrap items-center gap-x-1 text-sm text-muted">
			Already have an account?
			<Button variant="link" href={loginHref} class="min-h-10 px-0 text-sm">Sign in</Button>
		</p>
	</CardFooter>
</form>
