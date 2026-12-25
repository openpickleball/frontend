<script lang="ts">
	import type { Snippet } from 'svelte';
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
	import {
		CARD_HEIGHT,
		CARD_WIDTH,
		SHARE_URL,
		canvasBlob,
		drawCard,
		loadCardFonts,
		readCardColors,
		type CardSpec,
		type PaintedSpec,
		type ShareCard
	} from './share-card.js';

	/**
	 * The dialog for every share card (frontend#797, #805): a 1080 x 1350 picture drawn here, in
	 * the browser, from the words in `card`. The preview is that same canvas, so what the player
	 * sees is what they share. Nothing leaves the device until Share is pressed, and the picture
	 * follows the theme on screen when the dialog opens. The name is off until the player turns it
	 * on, and so is the event's name on an event's card (frontend#915). A card with switches of its own, the player card, gives them in `controls` and passes no
	 * name. The link is openpb.org and holds no player code. No cookie or storage name is used.
	 */
	let {
		card,
		name,
		testid,
		open = $bindable(false),
		onCloseAutoFocus,
		controls,
		note
	}: {
		card: ShareCard<CardSpec | PaintedSpec>;
		/** The player's display name, shown on the picture only when the switch is on. */
		name: string | null;
		/** Test id of the button that opens the dialog. Left out, there is none, and `open` opens it. */
		testid?: string;
		open?: boolean;
		/** Where focus goes when the dialog closes. Call `preventDefault()` to take it. */
		onCloseAutoFocus?: (event: Event) => void;
		/** A card's own switches, where the name switch is. */
		controls?: Snippet;
		/**
		 * A card's own last line: `share` for what a post holds, where the browser can share, and
		 * `more`, which always ends the line.
		 */
		note?: { share: string; more: string };
	} = $props();

	const SAVED = 'Picture saved.';

	let showName = $state(false);
	let showEvent = $state(false);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let blob = $state<Blob | null>(null);
	let canShare = $state(false);
	let problem = $state<string | null>(null);
	let sharing = $state(false);

	const spec = $derived(card.spec(showName ? name : null, showEvent ? card.event : null));

	// Each opening starts with both names off, so the choice is made each time.
	$effect(() => {
		if (open) return;
		showName = false;
		showEvent = false;
		problem = null;
		blob = null;
	});

	// Draw whenever the dialog is open and the picture's words change. The theme is read at the
	// moment of drawing, so it is the theme at the moment of sharing.
	$effect(() => {
		if (!open || !canvas) return;
		const target = canvas;
		const words = spec;
		const fileName = card.fileName;
		let live = true;
		// The picture from before these words can hold a name just turned off, so Share and Save
		// picture wait for the new one.
		blob = null;
		void (async () => {
			await loadCardFonts('paint' in words ? words.description : '').catch(() => {});
			if (!live) return;
			const ctx = target.getContext('2d');
			if (!ctx) {
				problem = "This browser can't draw the picture.";
				return;
			}
			if ('paint' in words) words.paint(ctx, readCardColors());
			else drawCard(ctx, words, readCardColors());
			const made = await canvasBlob(target);
			if (!live) return;
			blob = made;
			if (!made) problem = "This browser can't save the picture.";
			const probe = new File([made ?? new Blob()], fileName, { type: 'image/png' });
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
			const file = new File([blob], card.fileName, { type: 'image/png' });
			await navigator.share({ files: [file], text: card.text, url: SHARE_URL });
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
		link.download = card.fileName;
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		toast(SAVED);
	}
</script>

<Dialog bind:open>
	{#if testid}
		<DialogTrigger>
			{#snippet child({ props })}
				<Button
					{...props}
					variant="ghost"
					size="icon"
					class="size-11 shrink-0 text-muted hover:text-secondary"
					aria-label={card.title}
					title={card.title}
					data-testid={testid}
				>
					<ShareIcon aria-hidden="true" class="size-5" />
				</Button>
			{/snippet}
		</DialogTrigger>
	{/if}
	<!-- One column that can shrink, and buttons that wrap, so large text fits a phone. -->
	<DialogContent
		{onCloseAutoFocus}
		class="max-h-svh grid-cols-1 overflow-y-auto"
		data-testid="share-dialog"
	>
		<!-- grid-cols-1: a long word can't widen the title, which would put it under Close. -->
		<DialogHeader class="relative grid-cols-1 pr-12">
			<DialogTitle>{card.title}</DialogTitle>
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
		{#if card.event}
			<div class="grid gap-1">
				<div class="flex items-center justify-between gap-4">
					<Label for="share-event">Show the event's name</Label>
					<Switch id="share-event" bind:checked={showEvent} aria-describedby="share-event-help" />
				</div>
				<p id="share-event-help" class="text-sm text-muted">It can show where you were.</p>
			</div>
		{/if}
		{@render controls?.()}

		<div class="grid gap-3 sm:grid-cols-2">
			{#if canShare}
				<Button
					onclick={share}
					aria-disabled={!blob || sharing}
					class="min-w-0 flex-wrap whitespace-normal"
					data-testid="share-button"
				>
					<ShareIcon aria-hidden="true" />Share
				</Button>
			{/if}
			<Button
				variant={canShare ? 'outline' : 'default'}
				onclick={save}
				aria-disabled={!blob}
				class={['min-w-0 flex-wrap whitespace-normal', !canShare && 'sm:col-span-2']}
				data-testid="save-button"
			>
				<DownloadIcon aria-hidden="true" />Save picture
			</Button>
		</div>

		{#if problem}
			<p role="alert" class="text-sm text-danger">{problem}</p>
		{/if}
		<p class="text-sm text-muted" data-testid="share-note">
			{#if canShare && note}
				{note.share}
			{:else if canShare}
				Nothing leaves this device until you tap Share. The post links to openpb.org, and nothing in
				it identifies your account.
			{:else}
				This browser can't open a share menu. Save the picture, then post it where you like. Nothing
				is sent from here.
			{/if}
			{note?.more}
		</p>
	</DialogContent>
</Dialog>
