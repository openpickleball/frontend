/**
 * Review defect 1: a drag could stick. A lost pointer capture did not end it, and any mouse
 * button started one, so a later move without a press still moved the picture.
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import PictureCropDialog from './picture-crop-dialog.svelte';

type Save = (blob: Blob) => Promise<boolean>;
// Chromium encodes canvas.toBlob in idle time, which can take about 5 seconds in a headless page.
const WAIT = { timeout: 10_000 };

/** 128 x 64, made up: the left half red, the right half blue. */
async function halves(): Promise<ImageBitmap> {
	const canvas = document.createElement('canvas');
	canvas.width = 128;
	canvas.height = 64;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.fillStyle = 'rgb(255, 0, 0)';
	context.fillRect(0, 0, 64, 64);
	context.fillStyle = 'rgb(0, 0, 255)';
	context.fillRect(64, 0, 64, 64);
	return createImageBitmap(canvas);
}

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

async function setup() {
	const onSave = vi.fn<Save>(async () => true);
	await render(PictureCropDialog, { open: true, bitmap: await halves(), onSave });
	const dialog = page.getByRole('dialog', { name: 'Crop your picture' });
	await expect.element(dialog).toBeVisible();
	const frame = dialog
		.getByRole('img', { name: 'Picture position. Use the arrow keys to move it.' })
		.element() as HTMLElement;
	const box = frame.getBoundingClientRect();
	const y = box.top + box.height / 2;
	const at = (x: number, button = 0) => ({
		clientX: x,
		clientY: y,
		pointerId: 1,
		button,
		bubbles: true
	});
	return { dialog, frame, box, at, onSave };
}

/** Save, and the color at the left of the exported square. */
async function leftColor(
	dialog: ReturnType<typeof page.getByRole>,
	onSave: ReturnType<typeof vi.fn<Save>>
) {
	await dialog.getByRole('button', { name: 'Save' }).click();
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), WAIT);
	const blob = onSave.mock.calls[0]?.[0];
	if (!(blob instanceof Blob)) throw new Error('no blob');
	return pixel(blob, 100, 512);
}

describe('PictureCropDialog drag edges', { timeout: 30_000 }, () => {
	it('ends the drag when the pointer capture is lost', async () => {
		const { dialog, frame, box, at, onSave } = await setup();
		frame.dispatchEvent(new PointerEvent('pointerdown', at(box.right - 2)));
		frame.dispatchEvent(new PointerEvent('lostpointercapture', at(box.right - 2)));
		frame.dispatchEvent(new PointerEvent('pointermove', at(box.left)));
		// Still centered: red on the left.
		const [r, , b] = await leftColor(dialog, onSave);
		expect(r).toBeGreaterThan(200);
		expect(b).toBeLessThan(60);
	});

	it('does not drag with a mouse button other than the main one', async () => {
		const { dialog, frame, box, at, onSave } = await setup();
		frame.dispatchEvent(new PointerEvent('pointerdown', at(box.right - 2, 2)));
		frame.dispatchEvent(new PointerEvent('pointermove', at(box.left, 2)));
		frame.dispatchEvent(new PointerEvent('pointerup', at(box.left, 2)));
		const [r, , b] = await leftColor(dialog, onSave);
		expect(r).toBeGreaterThan(200);
		expect(b).toBeLessThan(60);
	});
});
