import { describe, expect, it } from 'vitest';
import { cropToBlob, initialView } from './picture-crop.js';

/** A made-up 64 x 64 source: the left half solid red, the right half transparent. */
async function halfTransparent(): Promise<ImageBitmap> {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 64;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.fillStyle = 'rgb(255, 0, 0)';
	context.fillRect(0, 0, 32, 64);
	return createImageBitmap(canvas);
}

/** The color of one pixel of a decoded image. */
function pixel(image: ImageBitmap, x: number, y: number): [number, number, number] {
	const canvas = document.createElement('canvas');
	canvas.width = image.width;
	canvas.height = image.height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.drawImage(image, 0, 0);
	const [r = 0, g = 0, b = 0] = context.getImageData(x, y, 1, 1).data;
	return [r, g, b];
}

describe('cropToBlob', () => {
	it('exports a 1024 square JPEG with transparent areas white, not black', async () => {
		const source = await halfTransparent();
		const blob = await cropToBlob(source, initialView(64, 64, 256));
		expect(blob.type).toBe('image/jpeg');
		const out = await createImageBitmap(blob);
		expect([out.width, out.height]).toEqual([1024, 1024]);
		const [r, g, b] = pixel(out, 900, 512);
		expect(Math.min(r, g, b)).toBeGreaterThan(240);
		// The opaque half keeps its color.
		const [red, green] = pixel(out, 100, 512);
		expect(red).toBeGreaterThan(200);
		expect(green).toBeLessThan(60);
	});
});
