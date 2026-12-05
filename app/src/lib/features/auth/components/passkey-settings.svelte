<script lang="ts">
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
	import type { Passkey } from '../two-factor.js';
	import { PASSKEY_CANCELLED, passkeyErrorMessage } from '../webauthn.js';

	/**
	 * The Passkeys section of the two-factor page: what a passkey is, the account's passkeys, and
	 * adding, renaming and removing one. `onchange` reads the page again after a rename or a
	 * removal, `onadded` after an add, with any new recovery codes to show once.
	 */
	let {
		passkeys,
		lastMethod,
		onchange,
		onadded
	}: {
		passkeys: Passkey[];
		/** Removing a passkey now would leave the account with no two-factor method. */
		lastMethod: boolean;
		onchange: () => void;
		onadded: (added: AddedPasskey) => void;
	} = $props();

	const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
	const nameOf = (passkey: Passkey) => passkey.name || 'Passkey';

	let name = $state('');
	let nameError = $state('');
	let busy = $state(false);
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
		try {
			const added = await addPasskey(name.trim());
			name = '';
			onadded(added);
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
			onchange();
		} catch (cause) {
			if (cause instanceof ReauthCancelled) return;
			const error = asAppError(cause);
			renameError = serverMessages(error).name ?? error.message;
		} finally {
			busy = false;
		}
	}

	let removing = $state<Passkey | null>(null);

	async function remove() {
		const passkey = removing;
		removing = null;
		if (!passkey || busy) return;
		busy = true;
		problem = null;
		try {
			await removePasskey(passkey.id);
			onchange();
		} catch (cause) {
			show(cause);
		} finally {
			busy = false;
		}
	}
</script>

<Section title="Passkeys" id="passkeys">
	<div class="grid gap-8">
		<p class="max-w-md text-base text-muted">
			A passkey signs you in with your fingerprint, face or screen lock, with no password to type.
			It can't be guessed or stolen by a fake site, so we recommend one.
		</p>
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
										variant="outline"
										size="sm"
										aria-disabled={busy}
										onclick={() => startRename(passkey)}
									>
										Rename<span class="sr-only">{` ${nameOf(passkey)}`}</span>
									</Button>
									<Button
										variant="destructive"
										size="sm"
										aria-disabled={busy}
										onclick={() => {
											problem = null;
											removing = passkey;
										}}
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
			<Button type="submit" aria-disabled={busy} aria-busy={busy} class="justify-self-start">
				{#if busy}<Spinner />{/if}
				Add a passkey
			</Button>
		</form>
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
	<AlertDialogContent>
		<AlertDialogHeader>
			<AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
			<AlertDialogDescription>
				{#if lastMethod}
					It's your last two-factor method, so this turns two-factor authentication off and your
					recovery codes stop working. You can still sign in with your password.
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
