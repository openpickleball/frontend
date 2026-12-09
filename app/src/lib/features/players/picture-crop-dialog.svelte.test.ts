import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import PictureCropDialog from './picture-crop-dialog.svelte';

const TITLE = 'Crop your picture';
const FRAME = 'Picture position. Use the arrow keys to move it.';
// Chromium encodes canvas.toBlob in idle time. The headless test page sometimes has none, and
// then the encode waits about 5 seconds for its fallback.
const WAIT = { timeout: 10_000 };

type Save = (blob: Blob) => Promise<boolean>;
type Paint = (context: CanvasRenderingContext2D) => void;

/** A made-up source drawn on a canvas. No photos. */
async function source(width: number, height: number, paint: Paint): Promise<ImageBitmap> {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	paint(context);
	return createImageBitmap(canvas);
}

/** 128 x 64: the left half red, the right half blue. */
const halves = () =>
	source(128, 64, (c) => {
		c.fillStyle = 'rgb(255, 0, 0)';
		c.fillRect(0, 0, 64, 64);
		c.fillStyle = 'rgb(0, 0, 255)';
		c.fillRect(64, 0, 64, 64);
	});

/** 64 x 64: white, with a black 16 x 16 square in the middle. */
const target = () =>
	source(64, 64, (c) => {
		c.fillStyle = 'rgb(255, 255, 255)';
		c.fillRect(0, 0, 64, 64);
		c.fillStyle = 'rgb(0, 0, 0)';
		c.fillRect(24, 24, 16, 16);
	});

async function pixel(blob: Blob, x: number, y: number): Promise<[number, number, number]> {
	const image = await createImageBitmap(blob);
	const canvas = document.createElement('canvas');
	canvas.width = image.width;
	canvas.height = image.height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.drawImage(image, 0, 0);
	const [r = 0, g = 0, b = 0] = context.getImageData(x, y, 1, 1).data;
	return [r, g, b];
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((yes) => (resolve = yes));
	return { promise, resolve };
}

async function setup(bitmap: ImageBitmap, onSave = vi.fn<Save>(async () => true), busy = false) {
	const screen = await render(PictureCropDialog, { open: true, bitmap, onSave, busy });
	const dialog = page.getByRole('dialog', { name: TITLE });
	await expect.element(dialog).toBeVisible();
	return {
		screen,
		dialog,
		onSave,
		frame: dialog.getByRole('img', { name: FRAME }),
		zoom: dialog.getByRole('slider', { name: 'Zoom' }),
		save: dialog.getByRole('button', { name: /^Sav/ }),
		cancel: dialog.getByRole('button', { name: 'Cancel' })
	};
}

/** The one blob sent to onSave. */
async function sent(onSave: ReturnType<typeof vi.fn>): Promise<Blob> {
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), WAIT);
	const blob = onSave.mock.calls[0]?.[0];
	if (!(blob instanceof Blob)) throw new Error('no blob');
	return blob;
}

describe('PictureCropDialog', { timeout: 30_000 }, () => {
	it('saves one 1024 x 1024 JPEG and closes', async () => {
		const { dialog, save, onSave } = await setup(await target());
		await save.click();
		const blob = await sent(onSave);
		expect(blob.type).toBe('image/jpeg');
		const image = await createImageBitmap(blob);
		expect([image.width, image.height]).toEqual([1024, 1024]);
		await expect.element(dialog).not.toBeInTheDocument();
	});

	it('has a focusable frame and a Zoom range from 1 to 4', async () => {
		const { frame, zoom } = await setup(await target());
		await expect.element(frame).toHaveAttribute('tabindex', '0');
		await expect.element(zoom).toHaveAttribute('type', 'range');
		await expect.element(zoom).toHaveAttribute('min', '1');
		await expect.element(zoom).toHaveAttribute('max', '4');
		await expect.element(zoom).toHaveValue('1');
	});

	it('moves the image with the arrow keys', async () => {
		const { frame, save, onSave } = await setup(await halves());
		// At first the middle of the source shows: red on the left of the square.
		(frame.element() as HTMLElement).focus();
		// Move the image left as far as it goes: only the blue half shows.
		for (let i = 0; i < 30; i++) await userEvent.keyboard('{ArrowLeft}');
		await save.click();
		const [r, , b] = await pixel(await sent(onSave), 100, 512);
		expect(b).toBeGreaterThan(200);
		expect(r).toBeLessThan(60);
	});

	it('starts centered, so the left of the square is red', async () => {
		const { save, onSave } = await setup(await halves());
		await save.click();
		const [r, , b] = await pixel(await sent(onSave), 100, 512);
		expect(r).toBeGreaterThan(200);
		expect(b).toBeLessThan(60);
	});

	it('zooms with the range input', async () => {
		const { zoom, save, onSave } = await setup(await target());
		const input = zoom.element() as HTMLInputElement;
		input.value = '4';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await expect.element(zoom).toHaveAttribute('aria-valuetext', '4x');
		await save.click();
		// At 4x the black square in the middle fills the frame.
		const [r, g, b] = await pixel(await sent(onSave), 100, 100);
		expect(Math.max(r, g, b)).toBeLessThan(60);
	});

	it('moves the image with a pointer drag', async () => {
		const { frame, save, onSave } = await setup(await halves());
		const el = frame.element() as HTMLElement;
		const box = el.getBoundingClientRect();
		const y = box.top + box.height / 2;
		const at = (x: number) => ({ clientX: x, clientY: y, pointerId: 1, bubbles: true });
		el.dispatchEvent(new PointerEvent('pointerdown', at(box.right - 2)));
		el.dispatchEvent(new PointerEvent('pointermove', at(box.left)));
		el.dispatchEvent(new PointerEvent('pointerup', at(box.left)));
		await save.click();
		const [r, , b] = await pixel(await sent(onSave), 100, 512);
		expect(b).toBeGreaterThan(200);
		expect(r).toBeLessThan(60);
	});

	it('sends nothing on Cancel and closes the bitmap', async () => {
		const bitmap = await target();
		const { dialog, cancel, onSave } = await setup(bitmap);
		await cancel.click();
		await expect.element(dialog).not.toBeInTheDocument();
		expect(onSave).not.toHaveBeenCalled();
		expect(bitmap.width).toBe(0);
	});

	it('sends nothing on Escape', async () => {
		const { dialog, onSave } = await setup(await target());
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog).not.toBeInTheDocument();
		expect(onSave).not.toHaveBeenCalled();
	});

	it('disables Save with a spinner while saving, and holds the dialog open', async () => {
		const answer = deferred<boolean>();
		const onSave = vi.fn<Save>(() => answer.promise);
		const { dialog, save, cancel } = await setup(await target(), onSave);
		await save.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), WAIT);
		await expect.element(save).toHaveAttribute('aria-disabled', 'true');
		await expect.element(save).toHaveTextContent('Saving…');
		await expect.element(dialog.getByRole('button', { name: 'Saving…' })).toBeVisible();
		await save.click({ force: true });
		await cancel.click({ force: true });
		await expect.element(dialog).toBeVisible();
		expect(onSave).toHaveBeenCalledTimes(1);
		answer.resolve(true);
		await expect.element(dialog, WAIT).not.toBeInTheDocument();
	});

	it('stays open when the save fails', async () => {
		const { dialog, save, onSave } = await setup(
			await target(),
			vi.fn<Save>(async () => false)
		);
		await save.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), WAIT);
		await expect.element(dialog).toBeVisible();
		await expect.element(save).not.toHaveAttribute('aria-disabled', 'true');
	});

	it('disables Save while the store is busy', async () => {
		const { save, onSave } = await setup(await target(), undefined, true);
		await expect.element(save).toHaveAttribute('aria-disabled', 'true');
		await save.click({ force: true });
		expect(onSave).not.toHaveBeenCalled();
	});

	it('shows an error passed to it', async () => {
		await render(PictureCropDialog, {
			open: true,
			bitmap: await target(),
			onSave: vi.fn(async () => true),
			error: 'Made-up problem.'
		});
		await expect.element(page.getByText('Made-up problem.')).toBeVisible();
	});
});
