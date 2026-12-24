<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { onMount, tick, untrack } from 'svelte';
	import { isAppError, loadFailedText, toAppError, type AppErrorKind } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialog,
		AlertDialogAction,
		AlertDialogCancel,
		AlertDialogContent,
		AlertDialogDescription,
		AlertDialogFooter,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { QrCode } from '#lib/ui/qr-code/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError, parseMfaCode } from '../forms.js';
	import { ReauthCancelled, canConfirm, withReauth } from '../reauth.svelte.js';
	import {
		activateTotp,
		deactivateTotp,
		getRecoveryCodes,
		getTotpSetup,
		listAuthenticators,
		regenerateRecoveryCodes,
		type Authenticators
	} from '../two-factor.js';
	import type { AddedPasskey } from '../passkeys.js';
	import { session } from '../session.svelte.js';
	import { passkeysSupported } from '../webauthn.js';
	import MfaCodeField from './mfa-code-field.svelte';
	import PasskeySettings from './passkey-settings.svelte';
	import RecoveryCodes from './recovery-codes.svelte';

	type View =
		| { status: 'loading' }
		| { status: 'error'; kind: AppErrorKind }
		| {
				status: 'off';
				secret: string;
				totpUrl: string;
				authenticators: Authenticators;
				/** The account the setup key was read for (review E2). */
				email: string | null;
		  }
		| { status: 'on'; authenticators: Authenticators }
		/** No method, and no way to confirm that it's them to add one. No setup key was read. */
		| { status: 'no-way'; authenticators: Authenticators }
		/** With `only`: the passkeys, whatever the app is. No setup key was read. */
		| { status: 'passkeys'; authenticators: Authenticators };

	/**
	 * The two-factor page's settings. `only="passkeys"` is the Passkeys page (frontend#574): the
	 * passkeys alone, with the recovery codes only when they were just made or could not be shown.
	 * It never reads a setup key, because each read makes a new one in the session, and a QR code
	 * being scanned on another tab would stop working.
	 */
	let { only }: { only?: 'passkeys' } = $props();

	const FIRST_NOTE =
		"You don't need to turn on two-factor authentication first. Your first passkey turns it on and gives you recovery codes.";

	/**
	 * Only a browser that can use passkeys adds one (`passkeysSupported`). Any browser lists the
	 * account's passkeys, to rename or remove one from a lost device (review C21).
	 */
	const passkeys = passkeysSupported();

	let view = $state<View>({ status: 'loading' });
	/** What the account has, once the page is read. Null while loading or after a failed read. */
	const shown = $derived(
		view.status === 'loading' || view.status === 'error' ? null : view.authenticators
	);
	/** What the loading, error and refresh messages call the page's content. */
	const subject = $derived(only ? 'passkeys' : 'two-factor settings');
	/** Counts the reads of the page, so only the newest one writes it. */
	let loadSeq = 0;
	/** The Passkeys section is adding, renaming or removing one. */
	let passkeyBusy = $state(false);
	/**
	 * The account an add started for: codes from an add that ended in another account are not
	 * shown. Noted when the add starts, since another account can sign in while the page stays
	 * open (review E1).
	 */
	let addStartedAs: string | null = null;
	/** The page's live region, which stays when the Passkeys section goes (review D2). */
	let announcement = $state('');

	async function say(message: string) {
		announcement = '';
		await tick();
		announcement = message;
	}

	/**
	 * After the last passkey goes in a browser that can't add one: the next control on the page, or
	 * the title (which `SettingsPage` makes focusable) on the Passkeys page, which has none.
	 */
	function nextControl(): HTMLElement | null {
		if (only) return document.querySelector('h1');
		return (
			document.getElementById('totp-code') ??
			document.getElementById('totp-turn-off') ??
			document.querySelector('h1')
		);
	}
	/** Turning the app off leaves two-factor on, with the account's passkeys. */
	const keepsPasskeys = $derived(view.status === 'on' && view.authenticators.passkeys.length > 0);
	/** Two-factor is on with an app or a passkey, so the recovery codes can be made anew. */
	const hasCodes = $derived(
		view.status === 'on' || (view.status === 'off' && view.authenticators.recoveryCodes !== null)
	);
	/** The account has no two-factor method, and this browser can add its first passkey. */
	const addsFirst = $derived(
		passkeys &&
			session.mfaEnrolled === false &&
			shown !== null &&
			!shown.totp &&
			shown.passkeys.length === 0
	);
	/** Codes just made, shown once until the page is left. */
	let shownCodes = $state<string[] | null>(null);
	let code = $state('');
	let codeError = $state('');
	let problem = $state<string | null>(null);
	let busy = $state(false);
	let confirmOff = $state(false);
	/** Set when TOTP turned on but its recovery codes could not be read to show them. */
	let codesProblem = $state<string | null>(null);
	const CODES_UNREAD =
		"We couldn't show your recovery codes. Two-factor is on: make new recovery codes to see a new set.";
	const CODES_UNREAD_PASSKEY =
		"We couldn't show your recovery codes. Your passkey was added: make new recovery codes to see a new set.";

	const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

	function onSince(authenticators: Authenticators): string {
		const at = authenticators.totp?.createdAt;
		return at
			? `Two-factor authentication is on, since ${dateFormat.format(at)}.`
			: 'Two-factor authentication is on.';
	}

	/**
	 * Read the page. `quiet` keeps what is shown until the new state is in, so a change made here
	 * keeps the player's place (review C10). A quiet read that fails keeps the page and says so.
	 */
	async function load({ quiet = false, opening = false } = {}) {
		// Only the newest read writes the page: an older one that answers late is dropped (review D3).
		const seq = ++loadSeq;
		const newest = () => seq === loadSeq;
		if (!quiet) view = { status: 'loading' };
		try {
			const authenticators = await listAuthenticators({ opening });
			if (!newest()) return;
			// The list is newer than what the session knows, if that differs.
			const none = !authenticators.totp && authenticators.passkeys.length === 0;
			if (none && session.passwordless) {
				view = { status: 'no-way', authenticators };
				return;
			}
			if (only) {
				view = { status: 'passkeys', authenticators };
				return;
			}
			if (authenticators.totp) {
				view = { status: 'on', authenticators };
				return;
			}
			// Still no app after a quiet read for a passkey change: keep the setup key on screen.
			// Each read of the setup makes a new key in the session, so the QR code the player may
			// have scanned would stop working (review D3).
			// Only for the same account: a new sign-in replaced the session, and its key with it (review E2).
			if (quiet && view.status === 'off' && session.isSignedIn && view.email === session.email) {
				view = { ...view, authenticators };
				return;
			}
			const email = session.email;
			const setup = await getTotpSetup();
			if (!newest()) return;
			const next: View =
				setup.status === 'off'
					? { status: 'off', secret: setup.secret, totpUrl: setup.totpUrl, authenticators, email }
					: { status: 'on', authenticators: await listAuthenticators() };
			if (newest()) view = next;
		} catch (cause) {
			if (!newest()) return;
			if (quiet && shown) {
				problem = `We couldn't refresh your ${subject}. Reload the page to see them.`;
			} else {
				view = { status: 'error', kind: toAppError(cause).kind };
			}
		}
	}

	// The root layout reads the same list as the app opens, so this read joins that one.
	onMount(() => void load({ opening: true }));

	// It can now, with a password set in another tab say: read the page again, with the setup.
	$effect(() => {
		if (view.status === 'no-way' && canConfirm() === true) untrack(() => void load());
	});

	/**
	 * This tab's session left the account the page shows (a sign out, an expiry or another
	 * account): its codes go now, and the page is read in full once an account is signed in
	 * again, so the setup key and the codes are that account's (review G1).
	 */
	let reloadOnSignIn = $state(false);
	onMount(() =>
		session.onLeaveSignedIn(() => {
			// Nothing from the account the page showed carries over (review H2).
			shownCodes = null;
			codesProblem = null;
			confirmOff = false;
			code = '';
			codeError = '';
			problem = null;
			reloadOnSignIn = true;
		})
	);
	$effect(() => {
		if (!reloadOnSignIn || !session.isSignedIn) return;
		untrack(() => {
			reloadOnSignIn = false;
			void load();
		});
	});

	// A passkey added or removed elsewhere, such as from the offer above the page, while this page
	// is open: read it again so the list, the state and the codes match (review C15).
	$effect(() => {
		const count = session.passkeys;
		if (count === null) return;
		untrack(() => {
			// A change this page made reads the page itself, once (review D3).
			if (busy || passkeyBusy) return;
			if (shown && shown.passkeys.length !== count) void load({ quiet: true });
		});
	});

	/** The account signed in now, to tell whether it is still the one an action started for. */
	const signedInAs = () => (session.isSignedIn ? session.email : null);

	/** Run a change. Cancel in the reauthentication prompt leaves everything as it was. */
	async function act(change: () => Promise<void>, onField?: (message: string) => boolean) {
		if (busy) return;
		busy = true;
		problem = null;
		const startedAs = signedInAs();
		try {
			await change();
		} catch (cause) {
			if (cause instanceof ReauthCancelled) return;
			// Another account is signed in now: its page gets no alert or code error (review I1).
			if (signedInAs() !== startedAs) return;
			const error = asAppError(cause);
			const message = isAppError(error) ? error.fields.code?.[0] : undefined;
			if (!(message && onField?.(message))) problem = error.message;
		} finally {
			busy = false;
		}
	}

	function turnOn(event: SubmitEvent) {
		event.preventDefault();
		const startedAs = signedInAs();
		codeError = '';
		const parsed = parseMfaCode(code, 'totp');
		if (!parsed.success) {
			codeError = parsed.error.issues[0].message;
			document.getElementById('totp-code')?.focus();
			return;
		}
		return act(
			async () => {
				await withReauth(() => activateTotp(parsed.data.code));
				// Another account signed in meanwhile: none of this account's codes show (review H1).
				if (signedInAs() !== startedAs) return;
				code = '';
				codesProblem = null;
				// TOTP is on now, whatever happens to the codes: always show the page as it is. Codes
				// still on screen, from a first passkey, stay unless new ones replace them (review C18).
				try {
					const read = (await withReauth(() => getRecoveryCodes()))?.codes ?? [];
					if (signedInAs() !== startedAs) return;
					if (read.length > 0) shownCodes = read;
				} catch {
					if (signedInAs() !== startedAs) return;
					if (!shownCodes) codesProblem = CODES_UNREAD;
				}
				await load();
			},
			(message) => {
				codeError = message;
				document.getElementById('totp-code')?.focus();
				return true;
			}
		);
	}

	function newCodes() {
		const startedAs = signedInAs();
		return act(async () => {
			const made = await withReauth(() => regenerateRecoveryCodes());
			// Another account signed in meanwhile: these codes are not its (review H1).
			if (signedInAs() !== startedAs) return;
			codesProblem = null;
			shownCodes = made.codes;
			// New codes leave the app as it was: keep the setup key on screen (review E3).
			await load({ quiet: true });
		});
	}

	/** A passkey was added: show its recovery codes once, when the backend made them. */
	async function passkeyAdded(added: AddedPasskey) {
		// An add that ended in another account shows nothing of its codes (review D4).
		if (session.isSignedIn && session.email === addStartedAs) {
			// An add that made no codes leaves the notice: codes it speaks of are still unseen.
			if (added.codesUnread) codesProblem = CODES_UNREAD_PASSKEY;
			else if (added.codes && added.codes.length > 0) {
				codesProblem = null;
				shownCodes = added.codes;
			}
		}
		await load({ quiet: true });
	}

	/** A rename or a remove. Once two-factor is off, the backend dropped the codes: so does the page. */
	async function passkeysChanged() {
		await load({ quiet: true });
		if (!shown) return;
		const { totp, passkeys: left, recoveryCodes } = shown;
		if (!totp && left.length === 0 && recoveryCodes === null) {
			shownCodes = null;
			codesProblem = null;
		}
	}

	function turnOff() {
		// With a passkey left, two-factor stays on and the codes still work: keep them on screen.
		const keepCodes = keepsPasskeys;
		return act(async () => {
			await withReauth(() => deactivateTotp());
			if (!keepCodes) {
				shownCodes = null;
				codesProblem = null;
			}
			await load();
		});
	}
</script>

<!-- flow-root: the fallbacks' mt-8 stays inside this block instead of collapsing through it. -->
<div class="flow-root" aria-busy={busy}>
	<p role="status" class="sr-only">{announcement}</p>
	<!-- The fallbacks sit 8 below the page title or notice (app/AGENTS.md). -->
	{#if view.status === 'loading'}
		<LoadingState label={`Loading your ${subject}…`} variant="page" />
	{:else if view.status === 'error'}
		<div class="mt-8">
			<p class="max-w-md text-base text-muted">
				{loadFailedText(view.kind, `your ${subject}`)}
			</p>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => load()}>Try again</Button>
		</div>
	{:else if view.status === 'off'}
		<!-- The section pattern (plans/ux-cleanup #283): a line, the title, then the content. -->
		<Section title="Authenticator app">
			<div class="grid gap-8">
				<div class="grid gap-4">
					<p class="max-w-md text-base text-muted">
						{#if view.authenticators.passkeys.length > 0}
							No authenticator app is set up. Add one to use a code from it as another way to
							confirm it's you.
						{:else}
							Two-factor authentication is off. Turn it on to ask for a code from an authenticator
							app each time you sign in, as well as your password.
						{/if}
					</p>
					<p class="max-w-md text-base text-muted">
						Scan this QR code with your authenticator app, or type the setup key into it.
					</p>
					<QrCode value={view.totpUrl} label="QR code for your authenticator app" />
					<div class="grid gap-1">
						<span class="text-base font-semibold text-secondary">Setup key</span>
						<code class="font-mono text-base break-all text-secondary">{view.secret}</code>
					</div>
				</div>
				<form method="post" onsubmit={turnOn} novalidate class="grid max-w-md gap-4">
					<MfaCodeField id="totp-code" kind="totp" bind:value={code} error={codeError} />
					<Button type="submit" aria-disabled={busy} aria-busy={busy} class="justify-self-start">
						{#if busy}<Spinner />{/if}
						Turn on
					</Button>
				</form>
			</div>
		</Section>
	{:else if view.status === 'no-way'}
		<Section title={only ? 'Your passkeys' : 'Authenticator app'}>
			<div class="grid max-w-md justify-items-start gap-4">
				<p class="text-base text-muted">
					Your account has no password, so we can't confirm it's you. Set a password first. Then you
					can {only ? 'add a passkey' : 'turn on two-factor authentication'}.
				</p>
				<Button
					variant="outline"
					class="max-w-full whitespace-normal"
					href={resolve(ROUTES.security)}
				>
					Password and security
				</Button>
			</div>
		</Section>
	{:else if view.status === 'on'}
		<Section title="Authenticator app">
			<div class="grid gap-4">
				<p class="max-w-md text-base text-muted">
					{onSince(view.authenticators)}
					{view.authenticators.passkeys.length > 0
						? 'Each sign-in asks for a code from your authenticator app or a passkey.'
						: 'Each sign-in asks for a code from your authenticator app.'}
				</p>
				<div>
					<Button
						id="totp-turn-off"
						variant="outline"
						onclick={() => (confirmOff = true)}
						aria-disabled={busy}
					>
						Turn off
					</Button>
				</div>
			</div>
		</Section>
	{/if}
	{#if shown && view.status !== 'no-way' && (only || passkeys || shown.passkeys.length > 0)}
		<PasskeySettings
			title={only ? 'Your passkeys' : undefined}
			firstNote={only && addsFirst ? FIRST_NOTE : undefined}
			passkeys={shown.passkeys}
			lastMethod={!shown.totp && shown.passkeys.length === 1}
			canAdd={passkeys}
			onchange={passkeysChanged}
			onadded={passkeyAdded}
			onaddstart={() => (addStartedAs = session.isSignedIn ? session.email : null)}
			announce={say}
			fallbackFocus={nextControl}
			bind:busy={passkeyBusy}
		/>
	{/if}
	<!-- Shown whenever codes were just made, or could not be shown, whatever the rest shows:
		they are shown once, so a failed read of the page must not hide them. -->
	{#if hasCodes || codesProblem || (shownCodes && shownCodes.length > 0)}
		<Section title="Recovery codes">
			<div class="grid gap-8">
				<!-- On the Passkeys page the button stays while the section does, so focus has a place. -->
				{#if shown && (hasCodes || only)}
					<div class="grid gap-4">
						{#if shown.recoveryCodes}
							<p class="max-w-md text-base text-muted">
								{shown.recoveryCodes.unused} of {shown.recoveryCodes.total} recovery codes unused.
							</p>
						{/if}
						<div>
							<Button variant="outline" onclick={newCodes} aria-disabled={busy}>
								Make new recovery codes
							</Button>
						</div>
					</div>
				{/if}
				{#if codesProblem}
					<Alert>
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{codesProblem}</AlertTitle>
					</Alert>
				{/if}
				{#if shownCodes && shownCodes.length > 0}
					<RecoveryCodes codes={shownCodes} />
				{/if}
			</div>
		</Section>
	{/if}
	{#if problem}
		<Alert variant="destructive" class="mt-8">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{problem}</AlertTitle>
		</Alert>
	{/if}
</div>

<AlertDialog bind:open={confirmOff}>
	<AlertDialogContent>
		<AlertDialogHeader>
			<AlertDialogTitle>
				{keepsPasskeys ? 'Turn off the authenticator app?' : 'Turn off two-factor?'}
			</AlertDialogTitle>
			<AlertDialogDescription>
				{#if keepsPasskeys}
					Your authenticator app won't be asked for any more. Your passkeys and recovery codes keep
					working. This also signs you out on your other devices.
				{:else}
					{#if session.passwordless}
						Signing in won't ask for a code any more, and your recovery codes stop working.
					{:else}
						Signing in will need only your password again, and your recovery codes stop working.
					{/if}
					This also signs you out on your other devices.
				{/if}
			</AlertDialogDescription>
		</AlertDialogHeader>
		<AlertDialogFooter>
			<AlertDialogCancel>Cancel</AlertDialogCancel>
			<AlertDialogAction
				variant="destructive-solid"
				onclick={() => {
					confirmOff = false;
					void turnOff();
				}}
			>
				{keepsPasskeys ? 'Turn off the app' : 'Turn off two-factor'}
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
