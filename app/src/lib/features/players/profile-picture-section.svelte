<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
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
	import { Avatar, AvatarFallback, AvatarImage } from '#lib/ui/avatar/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import PictureCropDialog from './picture-crop-dialog.svelte';
	import { initials } from './player-profile.svelte.js';
	import { PICTURE_REMOVED, PICTURE_SAVED, PICTURE_UNREADABLE } from './profile-copy.js';
	import type { ProfileStore } from './profile-store.svelte.js';

	/**
	 * Profile details' "Profile picture" section: the picture or the player's initials, and the
	 * buttons to add, change or remove it. It shows only when the player has a picture or the
	 * backend says they may add one, so nothing shows while pictures are off. The backend checks
	 * every change: hiding a button is only a convenience.
	 */
	let { store }: { store: ProfileStore } = $props();

	const ADD_ID = 'profile-picture-add';
	const ACCEPT = 'image/jpeg,image/png,image/webp';

	const profile = $derived(store.profile);
	const picture = $derived(store.picture);
	const mayUpload = $derived(profile?.pictureUploadAllowed ?? false);
	// Also kept while it has a message, such as a 403 that took away the right to upload.
	const shown = $derived(
		profile !== null && (picture !== null || mayUpload || store.pictureError !== null)
	);

	let input = $state<HTMLInputElement | null>(null);
	let bitmap = $state<ImageBitmap | null>(null);
	let cropping = $state(false);
	/** The chosen file could not be decoded. */
	let unreadable = $state(false);
	let asking = $state(false);

	const problem = $derived(unreadable ? PICTURE_UNREADABLE : store.pictureError);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// The backend no longer lets this player upload (a 403 and its re-read): the crop has nothing
	// left to save. Closing it closes the bitmap, and the section shows the message.
	$effect(() => {
		if (cropping && !mayUpload) cropping = false;
	});

	/** Counts file choices and removals. Only the latest choice's decode may open the crop. */
	let choice = 0;

	/**
	 * Decode a file the right way up. A browser that does not know `'from-image'` throws a
	 * TypeError for the option, so it gets one more try without options.
	 */
	async function decode(file: File): Promise<ImageBitmap> {
		try {
			return await createImageBitmap(file, { imageOrientation: 'from-image' });
		} catch (error) {
			if (error instanceof TypeError) return createImageBitmap(file);
			throw error;
		}
	}

	/**
	 * Decode the chosen file and open the crop. The input is cleared, so choosing the same file
	 * again fires another change. Nothing is sent for a file the browser cannot open.
	 */
	async function chosen(event: Event) {
		const el = event.currentTarget as HTMLInputElement;
		const file = el.files?.[0];
		el.value = '';
		if (!file) return;
		const mine = ++choice;
		unreadable = false;
		store.clearPictureError();
		let decoded: ImageBitmap;
		try {
			decoded = await decode(file);
		} catch {
			if (!destroyed && mine === choice) unreadable = true;
			return;
		}
		// Nothing will show this bitmap: the section went away, another file or a removal came
		// after it, or the player may no longer upload.
		if (destroyed || mine !== choice || !mayUpload) {
			decoded.close();
			return;
		}
		bitmap = decoded;
		cropping = true;
	}

	async function save(blob: Blob): Promise<boolean> {
		const saved = await store.uploadPicture(blob);
		if (saved) toast(PICTURE_SAVED);
		return saved;
	}

	async function remove() {
		if (store.pictureBusy) return;
		// A file still decoding was chosen before the removal: it no longer opens the crop.
		choice++;
		unreadable = false;
		const removed = await store.removePicture();
		asking = false;
		if (removed) toast(PICTURE_REMOVED);
	}

	/** No way out while the removal is in flight: its answer belongs to this dialog. */
	function setAsking(next: boolean) {
		if (next || !store.pictureBusy) asking = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (store.pictureBusy) blocked.preventDefault();
	}

	/**
	 * After a removal the Remove button is gone. Focus goes to Add a picture, or, when the section
	 * is gone too, to the page title, as other pages do when their focus target goes away.
	 */
	async function afterAsk(closeEvent: Event) {
		if (picture !== null) return;
		closeEvent.preventDefault();
		await tick();
		(
			document.getElementById(ADD_ID) ?? document.querySelector<HTMLElement>('h1[tabindex]')
		)?.focus();
	}
</script>

{#if shown}
	<Section title="Profile picture">
		<div class="grid gap-4">
			<div class="flex flex-wrap items-center gap-4">
				<!-- The buttons say whether there is a picture, so the avatar says nothing more. -->
				<!-- A new Avatar per picture: bits-ui would keep an old "loaded" and hide the initials. -->
				{#key picture?.large}
					<Avatar class="size-24" aria-hidden="true">
						{#if picture}
							<AvatarImage src={picture.large} alt="" />
						{/if}
						<AvatarFallback class="text-2xl">{initials(profile?.displayName ?? '')}</AvatarFallback>
					</Avatar>
				{/key}
				<div class="flex flex-wrap gap-3">
					{#if mayUpload}
						<Button
							id={ADD_ID}
							variant="outline"
							aria-disabled={store.pictureBusy}
							onclick={() => {
								if (!store.pictureBusy) input?.click();
							}}
						>
							{picture ? 'Change picture' : 'Add a picture'}
						</Button>
						<input
							bind:this={input}
							type="file"
							accept={ACCEPT}
							class="hidden"
							tabindex="-1"
							aria-hidden="true"
							onchange={chosen}
						/>
					{/if}
					{#if picture}
						<Button
							variant="outline"
							aria-disabled={store.pictureBusy}
							onclick={() => {
								if (!store.pictureBusy) asking = true;
							}}
						>
							Remove picture
						</Button>
					{/if}
				</div>
			</div>

			{#if problem && !cropping}
				<Alert variant="destructive" class="max-w-md">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem}</AlertTitle>
				</Alert>
			{/if}
		</div>
	</Section>
{/if}

<PictureCropDialog
	bind:open={cropping}
	{bitmap}
	onSave={save}
	busy={store.pictureBusy}
	error={store.pictureError}
/>

<AlertDialog bind:open={() => asking, setAsking}>
	<AlertDialogContent
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterAsk}
	>
		<AlertDialogHeader>
			<AlertDialogTitle>Remove your picture?</AlertDialogTitle>
			<AlertDialogDescription>Your initials will show in its place.</AlertDialogDescription>
		</AlertDialogHeader>
		<AlertDialogFooter>
			<AlertDialogCancel aria-disabled={store.pictureBusy}>Cancel</AlertDialogCancel>
			<AlertDialogAction
				aria-disabled={store.pictureBusy}
				aria-busy={store.pictureBusy}
				onclick={remove}
			>
				{#if store.pictureBusy}<Spinner />{/if}
				Remove
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
