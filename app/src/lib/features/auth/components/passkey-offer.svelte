<script lang="ts">
	import { onMount } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/ui/card/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError } from '../forms.js';
	import { addPasskey, type AddedPasskey } from '../passkeys.js';
	import { ReauthCancelled } from '../reauth.svelte.js';
	import { session } from '../session.svelte.js';
	import { PASSKEY_CANCELLED, passkeyErrorMessage } from '../webauthn.js';
	import RecoveryCodes from './recovery-codes.svelte';

	/**
	 * The step after a password sign-in (frontend#475): "Sign in faster next time", with Add a
	 * passkey and Not now. The sign-in page shows it when `passkeyStepDue()` says so, and `onfinish`
	 * goes on to where the player was going, after Not now or, once a passkey is added, Continue.
	 * Not now lives in memory only (`session.passkeyOffer`), so the offer comes back at the next
	 * sign-in.
	 */
	let { onfinish }: { onfinish: () => void } = $props();

	/** What the add made, shown until Continue, for the account it was made for. */
	let added = $state<{ email: string; result: AddedPasskey } | null>(null);
	let problem = $state<{ title: string; cancelled: boolean } | null>(null);
	/**
	 * Goes up each time this tab's session leaves the account: an add started before belongs to
	 * that account, so its hold, result and error are dropped and never shown again.
	 */
	let generation = $state(0);
	/** The generation of the add that is running, or null. */
	let running = $state<number | null>(null);
	const busy = $derived(running !== null && running === generation);

	onMount(() =>
		session.onLeaveSignedIn(() => {
			generation += 1;
			added = null;
			problem = null;
		})
	);

	const shownAdded = $derived(
		added !== null && session.isSignedIn && session.email === added.email ? added.result : null
	);

	async function add() {
		if (busy) return;
		const email = session.email;
		const mine = generation;
		running = mine;
		problem = null;
		const current = () => generation === mine && email !== null && session.email === email;
		try {
			const result = await addPasskey('');
			if (current() && email) {
				added = { email, result };
			}
		} catch (cause) {
			if (cause instanceof ReauthCancelled || !current()) return;
			const message = passkeyErrorMessage(cause);
			problem = message
				? { title: message, cancelled: message === PASSKEY_CANCELLED }
				: { title: asAppError(cause).message, cancelled: false };
		} finally {
			if (running === mine) running = null;
		}
	}

	/** The step replaces the sign-in form, and the added screen replaces the step: say so by focus. */
	function focusHeading(heading: HTMLElement) {
		heading.focus();
	}

	function notNow() {
		// Held while the add runs.
		if (busy) return;
		session.passkeyOffer = false;
		onfinish();
	}
</script>

{#if shownAdded}
	<Card aria-labelledby="passkey-step-title">
		<CardHeader>
			<CardTitle level="h1" id="passkey-step-title" tabindex={-1} {@attach focusHeading}>
				Your passkey was added
			</CardTitle>
		</CardHeader>
		<CardContent class="grid gap-4">
			<p>Next time, sign in with it instead of your password.</p>
			{#if shownAdded.codes}
				<RecoveryCodes codes={shownAdded.codes} />
			{:else if shownAdded.codesUnread}
				<p>
					We couldn't show your recovery codes. Make new ones on the two-factor page to see a new
					set.
				</p>
			{/if}
			<div>
				<Button id="passkey-step-continue" size="sm" class="min-h-11" onclick={onfinish}>
					Continue
				</Button>
			</div>
		</CardContent>
	</Card>
{:else if session.isSignedIn}
	<Card aria-labelledby="passkey-step-title">
		<CardHeader>
			<CardTitle level="h1" id="passkey-step-title" tabindex={-1} {@attach focusHeading}>
				Sign in faster next time
			</CardTitle>
		</CardHeader>
		<CardContent class="grid gap-4">
			<p>
				Sign in with your fingerprint, face or screen lock, with no password to type. A passkey
				can't be guessed or stolen by a fake site.
			</p>
			<div class="flex flex-wrap gap-3">
				<Button size="sm" class="min-h-11" aria-disabled={busy} aria-busy={busy} onclick={add}>
					{#if busy}<Spinner />{/if}
					Add a passkey
				</Button>
				<Button variant="outline" size="sm" class="min-h-11" aria-disabled={busy} onclick={notNow}>
					Not now
				</Button>
			</div>
			{#if problem}
				<Alert variant={problem.cancelled ? 'default' : 'destructive'}>
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem.title}</AlertTitle>
				</Alert>
			{/if}
		</CardContent>
	</Card>
{/if}
