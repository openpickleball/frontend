<script lang="ts">
	import { toast } from 'svelte-sonner';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import ShareIcon from '@lucide/svelte/icons/share';
	import XIcon from '@lucide/svelte/icons/x';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogClose,
		DialogContent,
		DialogDescription,
		DialogHeader,
		DialogTitle,
		DialogTrigger
	} from '#lib/ui/dialog/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { FORMAT_LABELS } from './ratings.js';
	import {
		CARD_HEIGHT,
		CARD_WIDTH,
		SHARE_URL,
		canvasBlob,
		cardFileName,
		cardSpec,
		drawCard,
		loadCardFonts,
		readCardColors,
		shareText
	} from './share-card.js';
	import type { Rating } from './types.js';

	/**
	 * The share card (frontend#797): a 1080 x 1350 picture drawn here, in the browser, from the
	 * rating the tile shows. The preview is that same canvas, so what the player sees is what they
	 * share. Nothing leaves the device until Share is pressed, and the picture follows the theme
	 * on screen when the dialog opens. The name is off until the player turns it on. The link is
	 * openpb.org and holds no player code. No cookie or storage name is used.
	 */
	let {
		rating,
		name
	}: {
		rating: Rating;
		/** The player's display name, shown on the picture only when the switch is on. */
		name: string | null;
	} = $props();

	const label = $derived(FORMAT_LABELS[rating.format]);
	const SAVED = 'Picture saved.';

	let open = $state(false);
	let showName = $state(false);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let blob = $state<Blob | null>(null);
	let canShare = $state(false);
	let problem = $state<string | null>(null);
	let sharing = $state(false);

	const spec = $derived(
		cardSpec({
			format: rating.format,
			value: rating.value,
			level: rating.reliabilityLevel,
			name: showName ? name : null
		})
	);

	// Each opening starts with the name off, so the choice is made each time.
	$effect(() => {
		if (open) return;
		showName = false;
		problem = null;
		blob = null;
	});

	// Draw whenever the dialog is open and the picture's words change. The theme is read at the
	// moment of drawing, so it is the theme at the moment of sharing.
	$effect(() => {
		if (!open || !canvas) return;
		const target = canvas;
		const words = spec;
		let live = true;
		void (async () => {
			await loadCardFonts().catch(() => {});
			if (!live) return;
			const ctx = target.getContext('2d');
			if (!ctx) {
				problem = "This browser can't draw the picture.";
				return;
			}
			drawCard(ctx, words, readCardColors());
			const made = await canvasBlob(target);
			if (!live) return;
			blob = made;
			if (!made) problem = "This browser can't save the picture.";
			const probe = new File([made ?? new Blob()], cardFileName(rating.format), {
				type: 'image/png'
			});
			canShare =
				typeof navigator.canShare === 'function' &&
				typeof navigator.share === 'function' &&
				navigator.canShare({ files: [probe] });
		})();
		return () => {
			live = false;
		};
	});

	async function share() {
		if (!blob || sharing) return;
		problem = null;
		sharing = true;
		try {
			const file = new File([blob], cardFileName(rating.format), { type: 'image/png' });
			await navigator.share({ files: [file], text: shareText(rating.format), url: SHARE_URL });
		} catch (error) {
			// Closing the share sheet is not a failure.
			if (!(error instanceof DOMException && error.name === 'AbortError')) {
				problem = "We couldn't open the share menu. Save the picture instead.";
			}
		} finally {
			sharing = false;
		}
	}

	function save() {
		if (!blob) return;
		problem = null;
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = cardFileName(rating.format);
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		toast(SAVED);
	}
</script>

<Dialog bind:open>
	<DialogTrigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="ghost"
				size="icon"
				class="size-11 shrink-0 text-muted hover:text-secondary"
				aria-label="Share your {label} rating"
				title="Share your {label} rating"
				data-testid="share-rating-{rating.format}"
			>
				<ShareIcon aria-hidden="true" class="size-5" />
			</Button>
		{/snippet}
	</DialogTrigger>
	<DialogContent class="max-h-svh overflow-y-auto" data-testid="share-dialog">
		<DialogHeader class="relative pr-12">
			<DialogTitle>Share your {label} rating</DialogTitle>
			<DialogDescription>This is the exact picture you'll share.</DialogDescription>
			<DialogClose
				aria-label="Close"
				class="absolute -top-2 right-0 inline-flex size-11 items-center justify-center rounded-full text-muted outline-none hover:text-secondary focus-visible:focus-ring"
			>
				<XIcon aria-hidden="true" class="size-5" />
			</DialogClose>
		</DialogHeader>

		<div
			role="img"
			aria-label={spec.description}
			class="mx-auto w-full max-w-48 md:max-w-56"
			data-testid="share-card"
		>
			<canvas
				bind:this={canvas}
				width={CARD_WIDTH}
				height={CARD_HEIGHT}
				aria-hidden="true"
				class="h-auto w-full rounded-sm border border-line"
			></canvas>
		</div>

		{#if name}
			<div class="flex items-center justify-between gap-4">
				<Label for="share-name">Show my name</Label>
				<Switch id="share-name" bind:checked={showName} />
			</div>
		{/if}

		<div class="grid gap-3 sm:grid-cols-2">
			{#if canShare}
				<Button onclick={share} aria-disabled={!blob || sharing} data-testid="share-button">
					<ShareIcon aria-hidden="true" />Share
				</Button>
			{/if}
			<Button
				variant={canShare ? 'outline' : 'default'}
				onclick={save}
				aria-disabled={!blob}
				class={canShare ? '' : 'sm:col-span-2'}
				data-testid="save-button"
			>
				<DownloadIcon aria-hidden="true" />Save picture
			</Button>
		</div>

		{#if problem}
			<p role="alert" class="text-sm text-danger">{problem}</p>
		{/if}
		<p class="text-sm text-muted" data-testid="share-note">
			{#if canShare}
				Nothing leaves this device until you tap Share. The post links to openpb.org, and nothing in
				it identifies your account.
			{:else}
				This browser can't open a share menu. Save the picture, then post it where you like. Nothing
				is sent from here.
			{/if}
		</p>
	</DialogContent>
</Dialog>
