<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { agreements } from '../agreements.svelte.js';
	import { asAppError } from '../forms.js';
	import { addPasskey, type AddedPasskey } from '../passkeys.js';
	import { ReauthCancelled } from '../reauth.svelte.js';
	import { session } from '../session.svelte.js';
	import { PASSKEY_CANCELLED, passkeyErrorMessage, passkeysSupported } from '../webauthn.js';
	import RecoveryCodes from './recovery-codes.svelte';

	/**
	 * The offer after a sign-in (frontend#440): a callout above the page, never a dialog, for an
	 * account known to have no passkey, where the browser can use one. It lives in memory only
	 * (`session.passkeyOffer`), so Not now, a sign out or another account ends it until the next
	 * sign-in. It waits while the agreements notice holds the account.
	 */
	const supported = passkeysSupported();

	/** What the add made, shown until Done, for the account it was made for. */
	let added = $state<{ email: string; result: AddedPasskey } | null>(null);
	let busy = $state(false);
	let problem = $state<{ title: string; cancelled: boolean } | null>(null);

	const offering = $derived(
		supported &&
			session.isSignedIn &&
			session.passkeyOffer &&
			session.passkeys === 0 &&
			agreements.status === 'clear'
	);
	const shownAdded = $derived(
		added !== null && session.isSignedIn && session.email === added.email ? added.result : null
	);

	async function add() {
		if (busy) return;
		const email = session.email;
		busy = true;
		problem = null;
		try {
			const result = await addPasskey('');
			if (email && session.email === email) {
				added = { email, result };
				await tick();
				document.getElementById('passkey-offer-done')?.focus();
			}
		} catch (cause) {
			if (cause instanceof ReauthCancelled) return;
			const message = passkeyErrorMessage(cause);
			problem = message
				? { title: message, cancelled: message === PASSKEY_CANCELLED }
				: { title: asAppError(cause).message, cancelled: false };
		} finally {
			busy = false;
		}
	}

	/** The callout on screen, to find what comes after it. */
	let callout = $state<HTMLElement | null>(null);
	const FOCUSABLE =
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	/** The first control after the callout, in the order Tab takes. */
	function nextControl(): HTMLElement | null {
		const from = callout;
		if (!from) return null;
		for (const element of document.querySelectorAll<HTMLElement>(FOCUSABLE)) {
			if (from.contains(element)) continue;
			if (!(from.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
			if (element.checkVisibility?.() === false) continue;
			return element;
		}
		return null;
	}

	/**
	 * End the callout by the player's own action. Focus moves to the next control on the page, so
	 * a keyboard player goes on from where the callout was, not from the top (criterion 15).
	 */
	async function close(end: () => void) {
		const next = nextControl();
		end();
		await tick();
		next?.focus();
	}

	function notNow() {
		return close(() => {
			session.passkeyOffer = false;
			problem = null;
		});
	}

	function done() {
		return close(() => {
			added = null;
		});
	}
</script>

{#if shownAdded}
	<section bind:this={callout} aria-label="Passkey added" class="grid gap-4 pt-4">
		<Alert>
			<KeyRoundIcon aria-hidden="true" />
			<AlertTitle>Your passkey was added.</AlertTitle>
			<AlertDescription class="grid gap-4">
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
					<Button
						id="passkey-offer-done"
						variant="outline"
						size="sm"
						class="min-h-11"
						onclick={done}
					>
						Done
					</Button>
				</div>
			</AlertDescription>
		</Alert>
	</section>
{:else if offering}
	<section bind:this={callout} aria-label="Add a passkey" class="grid gap-4 pt-4">
		<Alert>
			<KeyRoundIcon aria-hidden="true" />
			<AlertTitle>Add a passkey</AlertTitle>
			<AlertDescription class="grid gap-4">
				<p>
					Sign in with your fingerprint, face or screen lock, with no password to type. A passkey
					can't be guessed or stolen by a fake site.
				</p>
				<div class="flex flex-wrap gap-3">
					<Button size="sm" class="min-h-11" aria-disabled={busy} aria-busy={busy} onclick={add}>
						{#if busy}<Spinner />{/if}
						Add a passkey
					</Button>
					<Button variant="outline" size="sm" class="min-h-11" onclick={notNow}>Not now</Button>
				</div>
			</AlertDescription>
		</Alert>
		{#if problem}
			<Alert variant={problem.cancelled ? 'default' : 'destructive'}>
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem.title}</AlertTitle>
			</Alert>
		{/if}
	</section>
{/if}
