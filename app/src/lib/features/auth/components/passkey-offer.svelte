<script lang="ts">
	import { onMount, tick } from 'svelte';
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
	let problem = $state<{ title: string; cancelled: boolean } | null>(null);
	/**
	 * Goes up each time this tab's session leaves the account: an add started before belongs to
	 * that account, so its hold, result and error are dropped and never shown again (review K3).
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

	// While its add runs the callout stays, though `addPasskey` clears the offer before it
	// finishes, so focus stays in it until Done (review J3).
	const offering = $derived(
		supported &&
			session.isSignedIn &&
			(busy || (session.passkeyOffer && session.passkeys === 0 && agreements.status === 'clear'))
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
				await tick();
				document.getElementById('passkey-offer-done')?.focus();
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

	/** The callout on screen, to find what comes after it. */
	let callout = $state<HTMLElement | null>(null);
	const FOCUSABLE =
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex], [contenteditable]';
	/** Inputs that are pressed, not typed in: focusing them opens no on-screen keyboard. */
	const PRESSED = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'color']);

	/**
	 * Tab stops on it: not a roving -1 stop, not hidden or inert (review J1), not disabled, and
	 * visible, `visibility` included (review K2).
	 */
	function tabStop(element: HTMLElement): boolean {
		if (element.tabIndex < 0) return false;
		if (element.closest('[inert], [hidden]')) return false;
		if (element.matches(':disabled')) return false;
		return element.checkVisibility?.({ visibilityProperty: true }) !== false;
	}

	/** Typed in: focusing it would open a phone's keyboard (review J2). */
	function editable(element: HTMLElement): boolean {
		if (element.isContentEditable) return true;
		if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
		return element instanceof HTMLInputElement && !PRESSED.has(element.type);
	}

	/** The controls after the callout that Tab stops on and that open no keyboard, in order. */
	function nextControls(): HTMLElement[] {
		const from = callout;
		if (!from) return [];
		return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
			(element) =>
				!from.contains(element) &&
				Boolean(from.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) &&
				tabStop(element) &&
				!editable(element)
		);
	}

	/**
	 * End the callout by the player's own action. Focus moves to the next control on the page, so
	 * a keyboard player goes on from where the callout was, not from the top (criterion 15). A
	 * control that does not take focus is passed over for the one after it.
	 */
	async function close(end: () => void) {
		const next = nextControls();
		end();
		await tick();
		for (const element of next) {
			element.focus();
			if (document.activeElement === element) return;
		}
	}

	function notNow() {
		// Held while the add runs (review K1).
		if (busy) return;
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
					<Button
						variant="outline"
						size="sm"
						class="min-h-11"
						aria-disabled={busy}
						onclick={notNow}
					>
						Not now
					</Button>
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
