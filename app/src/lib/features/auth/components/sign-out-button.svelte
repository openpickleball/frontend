<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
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
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { holdsLinkAddress, inviteNext, loginUrl, signOutUrl } from '../guard.js';
	import { logout, signOutWarning } from '../services.js';

	let {
		class: className,
		button = true,
		busy = $bindable(false),
		held = false,
		label = 'Sign out',
		onsignedout,
		onCloseAutoFocus
	}: {
		class?: string;
		/** False: no button, only the warning dialog. The caller opens it with `start()`, from a menu. */
		button?: boolean;
		/** True while it signs out. Bind it to hold back anything else meanwhile. */
		busy?: boolean;
		/** True: the button does nothing for now, because something else must finish first. */
		held?: boolean;
		/** What the button says. */
		label?: string;
		/**
		 * Goes on from here, instead of to Sign in or the sign-out page. `worked` is false when the
		 * backend didn't confirm it: this device forgot the account, but the session may still be there.
		 */
		onsignedout?: (worked: boolean) => unknown;
		/** Where focus goes when the warning closes without signing out, when `button` is false. */
		onCloseAutoFocus?: (event: Event) => void;
	} = $props();
	/** Set when signing out would delete something from this device: the player decides first. */
	let warning = $state<string | null>(null);
	let asking = $state(false);

	/** Sign out, after the unsent-matches warning when there is one. */
	export function start() {
		if (busy || held) return;
		warning = signOutWarning();
		if (warning) {
			asking = true;
			return;
		}
		void signOut();
	}

	// The terms notice shows this button on the link pages and on an organizer's invite too. A link
	// request belongs to the account that opened it, so it is dropped. An invite may be for another
	// account of the same person, so it goes along. Neither stays behind in the history.
	function toSignIn() {
		const invite = inviteNext(window.location.pathname);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- loginUrl() gives a path of the app
		if (invite) return goto(loginUrl(invite), { replaceState: true });
		const login = resolve(ROUTES.login);
		return holdsLinkAddress(window.location) ? goto(login, { replaceState: true }) : goto(login);
	}

	/** Not confirmed: the page that says so and offers to try again. The guard would end there too. */
	function toSignOutPage() {
		const to = signOutUrl(window.location);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- signOutUrl() gives a path of the app
		return holdsLinkAddress(window.location) ? goto(to, { replaceState: true }) : goto(to);
	}

	async function signOut() {
		if (busy || held) return;
		busy = true;
		let worked = true;
		// Read now: signing out can take this button off the page.
		const goOn = onsignedout ?? ((ok: boolean) => (ok ? toSignIn() : toSignOutPage()));
		try {
			await logout();
		} catch {
			// logout() has already cleared the account here, so leave either way.
			worked = false;
		} finally {
			busy = false;
		}
		await goOn(worked);
	}
</script>

{#if button}
	<Button
		variant="outline"
		size="sm"
		aria-disabled={busy || held}
		aria-busy={busy}
		onclick={start}
		class={className}
	>
		{#if busy}<Spinner />{/if}
		{label}
	</Button>
{/if}

<AlertDialog bind:open={asking}>
	<AlertDialogContent {onCloseAutoFocus}>
		<AlertDialogHeader>
			<AlertDialogTitle>Sign out and delete unsent matches?</AlertDialogTitle>
			<AlertDialogDescription>{warning}</AlertDialogDescription>
		</AlertDialogHeader>
		<AlertDialogFooter>
			<AlertDialogCancel>Stay signed in</AlertDialogCancel>
			<AlertDialogAction
				variant="destructive-solid"
				onclick={() => {
					asking = false;
					void signOut();
				}}
			>
				Sign out and delete
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
