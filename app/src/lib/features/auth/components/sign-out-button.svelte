<script lang="ts">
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
	import { signOutWarning } from '../services.js';
	import { session } from '../session.svelte.js';
	import { signOut } from '../sign-out-flow.svelte.js';

	let {
		class: className,
		button = true,
		held = false,
		label = 'Sign out',
		from,
		onCloseAutoFocus
	}: {
		class?: string;
		/** False: no button, only the warning dialog. The caller opens it with `start()`, from a menu. */
		button?: boolean;
		/** True: the button does nothing for now, because something else must finish first. */
		held?: boolean;
		/** What the button says. */
		label?: string;
		/** The page whose own sign out this is. It says where to go on to (`afterSignOut`). */
		from?: () => Pick<URL, 'pathname' | 'search'>;
		/** Where focus goes when the warning closes without signing out, when `button` is false. */
		onCloseAutoFocus?: (event: Event) => void;
	} = $props();
	const blocked = $derived(session.signingOut || session.deleting || held);
	/** Set when signing out would delete something from this device: the player decides first. */
	let warning = $state<string | null>(null);
	let asking = $state(false);

	/** Sign out, after the unsent-matches warning when there is one. */
	export function start() {
		if (blocked) return;
		warning = signOutWarning();
		if (warning) {
			asking = true;
			return;
		}
		press();
	}

	function press() {
		if (!held) void signOut(from?.());
	}
</script>

{#if button}
	<Button
		variant="outline"
		size="sm"
		aria-disabled={blocked}
		aria-busy={session.signingOut}
		onclick={start}
		class={className}
	>
		{#if session.signingOut}<Spinner />{/if}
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
					press();
				}}
			>
				Sign out and delete
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
