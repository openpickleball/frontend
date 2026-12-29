<script lang="ts">
	import { untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '#lib/ui/dialog/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		MAX_ZOOM,
		MIN_ZOOM,
		cropToBlob,
		initialView,
		keyMove,
		moveBy,
		resizeFrame,
		scaleOf,
		zoomTo,
		type CropView
	} from './picture-crop.js';

	/**
	 * Crops a decoded picture to a square: drag it or move it with the arrow keys in the frame, and
	 * zoom with the range input. Save exports the square as a 1024 x 1024 JPEG and hands it to
	 * `onSave`. Cancel, Escape or a click outside send nothing. The dialog owns the bitmap: it
	 * closes it when the dialog closes, to free the memory a large photo takes.
	 */
	let {
		open = $bindable(false),
		bitmap,
		title = 'Crop your picture',
		onSave,
		busy = false,
		error = null,
		onclosed
	}: {
		open?: boolean;
		/** The chosen file, decoded. Closed when the dialog closes. */
		bitmap: ImageBitmap | null;
		title?: string;
		/** Send the square. True closes the dialog. */
		onSave: (blob: Blob) => Promise<boolean>;
		/** A picture change is already in flight. */
		busy?: boolean;
		/** Why the last save failed, in words for the player. */
		error?: string | null;
		/** The dialog closed. Without `preventDefault`, the browser puts focus back. */
		onclosed?: (event: Event) => void;
	} = $props();

	const FRAME_LABEL = 'Picture position. Use the arrow keys to move it.';

	let frameEl = $state<HTMLDivElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let view = $state<CropView | null>(null);
	let saving = $state(false);
	/** The browser could not draw or encode the square. */
	let exportError = $state<string | null>(null);
	/** The pointer that is dragging, and where it was last. */
	let drag: { id: number; x: number; y: number } | null = null;

	const held = $derived(saving || busy);
	const problem = $derived(exportError ?? error);

	// Free the bitmap when the dialog closes, or when another one replaces it.
	$effect(() => {
		const current = bitmap;
		if (!current || !open) return;
		return () => current.close();
	});

	// Each new picture starts at zoom 1, centered, with no message.
	$effect.pre(() => {
		void bitmap;
		view = null;
		exportError = null;
	});

	// Measure the frame, and keep the same crop when it changes size (a rotated phone).
	$effect(() => {
		const el = frameEl;
		const source = bitmap;
		if (!el || !source) return;
		const measure = () => {
			const side = el.clientWidth;
			if (side <= 0) return;
			const now = untrack(() => view);
			view = now ? resizeFrame(now, side) : initialView(source.width, source.height, side);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	});

	// Draw the view. The canvas has device pixels, so the preview stays sharp.
	$effect(() => {
		const el = canvas;
		const source = bitmap;
		const current = view;
		if (!el || !source || !current) return;
		const ratio = window.devicePixelRatio || 1;
		const side = Math.round(current.frame * ratio);
		if (el.width !== side) el.width = side;
		if (el.height !== side) el.height = side;
		const context = el.getContext('2d');
		if (!context) return;
		const scale = scaleOf(current);
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		// White behind clear parts, as the saved JPEG has.
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, current.frame, current.frame);
		context.drawImage(source, current.x, current.y, source.width * scale, source.height * scale);
	});

	function pointerDown(event: PointerEvent) {
		// Only the main button (a touch, a pen or a left click) drags.
		if (!view || event.button !== 0) return;
		drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
		// The element may not support capture for a synthetic pointer: the drag still works.
		try {
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		} catch {
			// Nothing to do.
		}
	}

	function pointerMove(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId || !view) return;
		view = moveBy(view, event.clientX - drag.x, event.clientY - drag.y);
		drag = { ...drag, x: event.clientX, y: event.clientY };
	}

	function pointerEnd(event: PointerEvent) {
		if (drag?.id === event.pointerId) drag = null;
	}

	function keydown(event: KeyboardEvent) {
		if (!view) return;
		const next = keyMove(view, event.key);
		if (!next) return;
		event.preventDefault();
		view = next;
	}

	function zoomInput(event: Event) {
		if (!view) return;
		view = zoomTo(view, Number((event.currentTarget as HTMLInputElement).value));
	}

	async function save() {
		if (held || !bitmap) return;
		// Not measured yet: the first view's crop is the same in a frame of any size.
		const current = view ?? initialView(bitmap.width, bitmap.height, 1);
		saving = true;
		exportError = null;
		try {
			let blob: Blob;
			try {
				blob = await cropToBlob(bitmap, current);
			} catch (cause) {
				exportError = cause instanceof Error ? cause.message : String(cause);
				return;
			}
			if (await onSave(blob)) open = false;
		} finally {
			saving = false;
		}
	}

	/** No way out while a save is in flight: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !held) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (held) blocked.preventDefault();
	}
</script>

<Dialog bind:open={() => open, setOpen}>
	<DialogContent
		class="max-h-svh overflow-y-auto"
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={onclosed}
	>
		<DialogHeader>
			<DialogTitle>{title}</DialogTitle>
			<DialogDescription>
				Drag the picture or use Zoom to choose what shows in the square.
			</DialogDescription>
		</DialogHeader>

		<div class="grid justify-items-center gap-4">
			<!--
				The frame is an image whose position the player moves, so it takes focus and the arrow
				keys. The label says so.
			-->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				bind:this={frameEl}
				role="img"
				aria-label={FRAME_LABEL}
				tabindex="0"
				class="relative aspect-square w-full max-w-xs cursor-move touch-none overflow-hidden border border-line"
				onpointerdown={pointerDown}
				onpointermove={pointerMove}
				onpointerup={pointerEnd}
				onpointercancel={pointerEnd}
				onlostpointercapture={pointerEnd}
				onkeydown={keydown}
			>
				<canvas bind:this={canvas} class="size-full" aria-hidden="true"></canvas>
			</div>

			<label class="grid w-full max-w-xs gap-2">
				<span class="text-base font-semibold">Zoom</span>
				<input
					type="range"
					min={MIN_ZOOM}
					max={MAX_ZOOM}
					step="0.1"
					value={view?.zoom ?? MIN_ZOOM}
					aria-valuetext="{Math.round((view?.zoom ?? MIN_ZOOM) * 10) / 10}x"
					oninput={zoomInput}
					class="w-full accent-secondary"
				/>
			</label>
		</div>

		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}

		<DialogFooter>
			<Button variant="outline" aria-disabled={held} onclick={() => setOpen(false)}>Cancel</Button>
			<Button aria-disabled={held} aria-busy={saving} onclick={save}>
				{#if saving}<Spinner />{/if}
				{saving ? 'Saving…' : 'Save'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
