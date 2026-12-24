<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialog,
		AlertDialogCancel,
		AlertDialogContent,
		AlertDialogDescription,
		AlertDialogFooter,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError, serverMessages } from '../forms.js';
	import {
		PASSKEY_NAME_MAX,
		addPasskey,
		removePasskey,
		renamePasskey,
		type AddedPasskey
	} from '../passkeys.js';
	import { ReauthCancelled } from '../reauth.svelte.js';
	import { session } from '../session.svelte.js';
	import type { Passkey } from '../two-factor.js';
	import { PASSKEY_CANCELLED, passkeyErrorMessage } from '../webauthn.js';

	/**
	 * The Passkeys section of the two-factor page and of the Passkeys page: what a passkey is, the
	 * account's passkeys, and adding, renaming and removing one. `onchange` reads the page again
	 * after a rename or a removal, `onadded` after an add, with any new recovery codes to show once.
	 * Each keeps the section in place, so this says what changed in a polite live region and puts
	 * focus back where the player was (review C10). Where the browser can't add one (`canAdd`
	 * false), the list still renames and removes, which need no passkey (review C21).
	 */
	let {
		title = 'Passkeys',
		firstNote,
		passkeys,
		lastMethod,
		canAdd = true,
		onchange,
		onadded,
		onaddstart = () => undefined,
		announce,
		fallbackFocus = () => null,
		busy = $bindable(false)
	}: {
		/** The section's title. */
		title?: string;
		/** Said under the intro, for an account about to add its first two-factor method. */
		firstNote?: string;
		passkeys: Passkey[];
		/** Removing a passkey now would leave the account with no two-factor method. */
		lastMethod: boolean;
		/** This browser can make a passkey. */
		canAdd?: boolean;
		onchange: () => Promise<void>;
		onadded: (added: AddedPasskey) => Promise<void>;
		/** An add starts: the page notes which account it is for (review E1). */
		onaddstart?: () => void;
		/**
		 * Say a change in the page's own live region, which stays when this section goes, as it
		 * does after the last passkey in a browser that can't add one (review D2). Without it, the
		 * section's own region says it.
		 */
		announce?: (message: string) => Promise<void>;
		/** Where focus goes when nothing in this section is left to take it. */
		fallbackFocus?: () => HTMLElement | null;
		/** True while an add, a rename or a remove runs. */
		busy?: boolean;
	} = $props();

	const ADD_ID = 'passkey-add';
	const renameId = (passkey: Passkey) => `passkey-rename-${passkey.id}`;
	const removeId = (passkey: Passkey) => `passkey-remove-${passkey.id}`;
	/** The live region's text. */
	let announcement = $state('');

	/** Say `message` once the list shows the change, then focus `target`, if it is still there. */
	async function done(message: string, target: () => HTMLElement | null) {
		if (announce) {
			await announce(message);
		} else {
			announcement = '';
			await tick();
			announcement = message;
		}
		(target() ?? firstRename() ?? fallbackFocus())?.focus();
	}

	/** Where focus goes when the Add button is not shown: the first passkey left. */
	function firstRename(): HTMLElement | null {
		const first = passkeys[0];
		return first ? document.getElementById(renameId(first)) : null;
	}

	const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
	const nameOf = (passkey: Passkey) => passkey.name || 'Passkey';

	let name = $state('');
	let nameError = $state('');
	let problem = $state<{ title: string; cancelled: boolean } | null>(null);

	/** Say what went wrong. A cancelled prompt says nothing; a cancelled sheet is not an error. */
	function show(cause: unknown, onName?: (message: string) => void) {
		if (cause instanceof ReauthCancelled) return;
		const message = passkeyErrorMessage(cause);
		if (message) {
			problem = { title: message, cancelled: message === PASSKEY_CANCELLED };
			return;
		}
		const error = asAppError(cause);
		const field = serverMessages(error).name;
		if (field && onName) onName(field);
		else problem = { title: error.message, cancelled: false };
	}

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		problem = null;
		nameError = '';
		onaddstart();
		try {
			const added = await addPasskey(name.trim());
			name = '';
			await onadded(added);
			await done('Passkey added', () => document.getElementById(ADD_ID));
		} catch (cause) {
			show(cause, (message) => {
				nameError = message;
				document.getElementById('passkey-name')?.focus();
			});
		} finally {
			busy = false;
		}
	}

	let renaming = $state<Passkey | null>(null);
	let newName = $state('');
	let renameError = $state('');

	function startRename(passkey: Passkey) {
		// Busy: the button looks disabled, so Enter opens nothing (review C22).
		if (busy) return;
		renaming = passkey;
		newName = passkey.name;
		renameError = '';
		problem = null;
	}

	async function rename(event: SubmitEvent) {
		event.preventDefault();
		const passkey = renaming;
		if (!passkey || busy) return;
		const trimmed = newName.trim();
		if (trimmed === '') {
			renameError = 'Enter a name.';
			return;
		}
		busy = true;
		renameError = '';
		try {
			await renamePasskey(passkey.id, trimmed);
			renaming = null;
			await onchange();
			await done('Passkey renamed', () => document.getElementById(renameId(passkey)));
		} catch (cause) {
			if (cause instanceof ReauthCancelled) return;
			const error = asAppError(cause);
			renameError = serverMessages(error).name ?? error.message;
		} finally {
			busy = false;
		}
	}

	let removing = $state<Passkey | null>(null);
	/** The remove was confirmed: focus goes to Add afterwards, not back to the removed row. */
	let removeConfirmed = false;

	function startRemove(passkey: Passkey) {
		if (busy) return;
		problem = null;
		removeConfirmed = false;
		removing = passkey;
	}

	async function remove() {
		const passkey = removing;
		removeConfirmed = true;
		removing = null;
		if (!passkey || busy) return;
		busy = true;
		problem = null;
		try {
			await removePasskey(passkey.id);
			await onchange();
			await done('Passkey removed', () => document.getElementById(ADD_ID));
		} catch (cause) {
			show(cause);
			// Nothing was removed: focus goes back to its Remove button, which the closed dialog
			// did not return it to (review D1).
			await tick();
			(
				document.getElementById(removeId(passkey)) ??
				document.getElementById(ADD_ID) ??
				firstRename() ??
				fallbackFocus()
			)?.focus();
		} finally {
			busy = false;
		}
	}
</script>

<Section {title} id="passkeys">
	<div class="grid gap-8">
		<div class="grid gap-4">
			<p class="max-w-md text-base text-muted">
				A passkey signs you in with your fingerprint, face or screen lock, with no password to type.
				It can't be guessed or stolen by a fake site, so we recommend one.
			</p>
			{#if firstNote}<p class="max-w-md text-base text-muted">{firstNote}</p>{/if}
		</div>
		{#if passkeys.length > 0}
			<ItemGroup aria-label="Your passkeys">
				{#each passkeys as passkey (passkey.id)}
					<li>
						<Item>
							<ItemContent>
								<ItemTitle class="wrap-anywhere">{nameOf(passkey)}</ItemTitle>
								<ItemDescription>
									<span class="block">Added {dateFormat.format(passkey.createdAt)}</span>
									<span class="block">
										{passkey.lastUsedAt
											? `Last used ${dateFormat.format(passkey.lastUsedAt)}`
											: 'Not used yet'}
									</span>
								</ItemDescription>
								<div class="mt-2 flex flex-wrap gap-3">
									<Button
										id={renameId(passkey)}
										variant="outline"
										size="sm"
										aria-disabled={busy}
										onclick={() => startRename(passkey)}
									>
										Rename<span class="sr-only">{` ${nameOf(passkey)}`}</span>
									</Button>
									<Button
										id={removeId(passkey)}
										variant="destructive"
										size="sm"
										aria-disabled={busy}
										onclick={() => startRemove(passkey)}
									>
										Remove<span class="sr-only">{` ${nameOf(passkey)}`}</span>
									</Button>
								</div>
							</ItemContent>
						</Item>
					</li>
				{/each}
			</ItemGroup>
		{/if}
		{#if canAdd}
			<form method="post" onsubmit={add} novalidate class="grid max-w-md gap-4">
				<TextField
					id="passkey-name"
					name="name"
					label="Name (optional)"
					hint="So you can tell your passkeys apart, such as the device it's on."
					maxlength={PASSKEY_NAME_MAX}
					autocomplete="off"
					bind:value={name}
					error={nameError}
				/>
				<Button
					id={ADD_ID}
					type="submit"
					aria-disabled={busy}
					aria-busy={busy}
					class="justify-self-start"
				>
					{#if busy}<Spinner />{/if}
					Add a passkey
				</Button>
			</form>
		{:else}
			<p class="max-w-md text-base text-muted">This browser can't add a passkey.</p>
		{/if}
		{#if !announce}
			<p role="status" class="sr-only">{announcement}</p>
		{/if}
		{#if problem}
			<Alert variant={problem.cancelled ? 'default' : 'destructive'} class="max-w-md">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem.title}</AlertTitle>
			</Alert>
		{/if}
	</div>
</Section>

<Dialog
	open={renaming !== null}
	onOpenChange={(open) => {
		if (!open) renaming = null;
	}}
>
	<DialogContent>
		<form method="post" onsubmit={rename} novalidate class="grid gap-8">
			<DialogHeader>
				<DialogTitle>Rename passkey</DialogTitle>
				<DialogDescription>Give it a name you'll recognize.</DialogDescription>
			</DialogHeader>
			<TextField
				id="passkey-rename"
				name="name"
				label="Name"
				maxlength={PASSKEY_NAME_MAX}
				autocomplete="off"
				bind:value={newName}
				error={renameError}
			/>
			<DialogFooter>
				<Button variant="outline" onclick={() => (renaming = null)}>Cancel</Button>
				<Button type="submit" aria-disabled={busy} aria-busy={busy}>
					{#if busy}<Spinner />{/if}
					Save
				</Button>
			</DialogFooter>
		</form>
	</DialogContent>
</Dialog>

<AlertDialog
	open={removing !== null}
	onOpenChange={(open) => {
		if (!open) removing = null;
	}}
>
	<AlertDialogContent
		onCloseAutoFocus={(event) => {
			// After a remove, `done` puts focus on Add: the row it came from goes.
			if (removeConfirmed) event.preventDefault();
		}}
	>
		<AlertDialogHeader>
			<AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
			<AlertDialogDescription>
				{#if lastMethod}
					It's your last two-factor method, so this turns two-factor authentication off and your
					recovery codes stop working.
					{#if session.passwordless}
						You can still sign in with an account you connected.
					{:else}
						You can still sign in with your password.
					{/if}
				{:else}
					You won't be able to sign in with it any more.
				{/if}
				This also signs you out on your other devices.
			</AlertDialogDescription>
		</AlertDialogHeader>
		<AlertDialogFooter>
			<AlertDialogCancel>Cancel</AlertDialogCancel>
			<Button variant="destructive-solid" onclick={() => void remove()}>Remove passkey</Button>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
