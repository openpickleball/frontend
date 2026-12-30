<script lang="ts">
	import { onDestroy, tick, type Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialogDescription,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Avatar, AvatarFallback, AvatarImage } from '#lib/ui/avatar/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { ConfirmDialog } from '#lib/ui/confirm-dialog/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import PictureCropDialog from './picture-crop-dialog.svelte';
	import { initials } from './player-profile.svelte.js';
	import { PICTURE_REMOVED, PICTURE_SAVED, PICTURE_UNREADABLE } from './profile-copy.js';
	import type { Picture, PictureOutcome } from './types.js';

	/**
	 * A section with a picture or initials, and the buttons to add, change or remove it. A player's
	 * details and a club's admin page use it. It shows only with a picture or while one may be added,
	 * or with a message. The caller sends the changes and gives the texts that differ. The backend
	 * checks every change: hiding a button is only a convenience.
	 */
	let {
		title,
		name,
		picture,
		mayUpload,
		busy,
		error,
		onupload,
		onremove,
		onclear,
		confirm,
		addId,
		hint,
		cropTitle,
		notice
	}: {
		title: string;
		/** Whose picture it is, for the initials. */
		name: string;
		picture: Picture | null;
		mayUpload: boolean;
		/** A change is out. */
		busy: boolean;
		/** Why the last change failed, in words for the player. */
		error: string | null;
		/** Send the cropped square. */
		onupload: (file: Blob) => Promise<PictureOutcome>;
		/** Remove the picture. True when it is gone. */
		onremove: () => Promise<boolean>;
		/** Forget `error`: another file was chosen. */
		onclear: () => void;
		/** What the dialog before a removal says. */
		confirm: { title: string; text: string };
		/** The id of the Add button, unique on its page. */
		addId: string;
		/** What to say beside an upload. */
		hint?: string;
		/** The crop dialog's title, when it isn't the player's own picture. */
		cropTitle?: string;
		/** What stopped the last change, in place of `error`, when it takes more than words. */
		notice?: Snippet;
	} = $props();

	const ACCEPT = 'image/jpeg,image/png,image/webp';

	// Also kept while it has a message, such as a 403 that took away the right to upload.
	const shown = $derived(picture !== null || mayUpload || error !== null);

	let input = $state<HTMLInputElement | null>(null);
	let bitmap = $state<ImageBitmap | null>(null);
	let cropping = $state(false);
	/** The chosen file could not be decoded. */
	let unreadable = $state(false);
	let asking = $state(false);
	let message = $state<HTMLDivElement | null>(null);
	/** The last upload ended with `over`: its message is here, not in the crop. */
	let over = false;

	const problem = $derived(unreadable ? PICTURE_UNREADABLE : error);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// The backend no longer lets an upload (a 403 and its re-read): the crop has nothing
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
		over = false;
		onclear();
		let decoded: ImageBitmap;
		try {
			decoded = await decode(file);
		} catch {
			if (!destroyed && mine === choice) unreadable = true;
			return;
		}
		// Nothing will show this bitmap: the section went away, another file or a removal came
		// after it, or an upload is no longer allowed.
		if (destroyed || mine !== choice || !mayUpload) {
			decoded.close();
			return;
		}
		bitmap = decoded;
		cropping = true;
	}

	async function save(blob: Blob): Promise<boolean> {
		const outcome = await onupload(blob);
		if (outcome === 'saved') toast(PICTURE_SAVED);
		if (outcome !== 'over') return outcome === 'saved';
		over = true;
		// The crop can have closed already, because an upload isn't allowed any more.
		if (!cropping) void tick().then(() => message?.focus());
		return true;
	}

	/** After `over`, focus goes to the message, because the button may be gone. */
	function afterCrop(event: Event) {
		if (!over || !message) return;
		event.preventDefault();
		message.focus();
	}

	async function remove() {
		if (busy) return;
		// A file still decoding was chosen before the removal: it no longer opens the crop.
		choice++;
		unreadable = false;
		const removed = await onremove();
		asking = false;
		if (removed) toast(PICTURE_REMOVED);
	}

	/**
	 * After a removal the Remove button is gone. Focus goes to Add a picture, or, when the section
	 * is gone too, to the page title, as other pages do when their focus target goes away.
	 */
	function afterAsk(): false | void {
		// The Remove button is still there: the browser returns focus to it.
		if (picture !== null) return false;
		void tick().then(() =>
			(
				document.getElementById(addId) ?? document.querySelector<HTMLElement>('h1[tabindex]')
			)?.focus()
		);
	}
</script>

{#if shown}
	<Section {title}>
		<div class="grid gap-4">
			<div class="flex flex-wrap items-center gap-4">
				<!-- The buttons say whether there is a picture, so the avatar says nothing more. -->
				<!-- A new Avatar per picture: bits-ui would keep an old "loaded" and hide the initials. -->
				{#key picture?.large}
					<Avatar class="size-24" aria-hidden="true">
						{#if picture}
							<AvatarImage src={picture.large} alt="" />
						{/if}
						<AvatarFallback class="text-2xl">{initials(name)}</AvatarFallback>
					</Avatar>
				{/key}
				<div class="flex flex-wrap gap-3">
					{#if mayUpload}
						<Button
							id={addId}
							variant="outline"
							class="max-w-full whitespace-normal"
							aria-disabled={busy}
							onclick={() => {
								if (!busy) input?.click();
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
							class="max-w-full whitespace-normal"
							aria-disabled={busy}
							onclick={() => {
								if (!busy) asking = true;
							}}
						>
							Remove picture
						</Button>
					{/if}
				</div>
			</div>

			{#if hint && mayUpload}
				<p class="max-w-md text-muted">{hint}</p>
			{/if}

			{#if notice && !cropping}
				<div bind:this={message} tabindex="-1" class="max-w-md outline-none">
					{@render notice()}
				</div>
			{:else if problem && !cropping}
				<Alert bind:ref={message} tabindex={-1} variant="destructive" class="max-w-md outline-none">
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
	title={cropTitle}
	onSave={save}
	{busy}
	{error}
	onclosed={afterCrop}
/>

<ConfirmDialog bind:open={asking} {busy} action="Remove" onconfirm={remove} onclosed={afterAsk}>
	{#snippet header()}
		<AlertDialogHeader>
			<AlertDialogTitle>{confirm.title}</AlertDialogTitle>
			<AlertDialogDescription>{confirm.text}</AlertDialogDescription>
		</AlertDialogHeader>
	{/snippet}
</ConfirmDialog>
