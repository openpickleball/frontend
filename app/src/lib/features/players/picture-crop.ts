/**
 * The math behind cropping a profile picture to a square, kept pure so it can be tested at the
 * edges. A view shows a source image of `width` x `height` pixels in a square frame of `frame`
 * CSS pixels. At zoom 1 the image covers the frame (its short side fits the frame), and the
 * zoom goes up to 4. `x` and `y` are where the image's top-left corner sits, in frame pixels
 * from the frame's top-left corner, so they are 0 or less. Every function here returns a view
 * whose image covers the whole frame, so the exported square never has a blank edge.
 */

/** The image covers the frame. */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** How far one arrow key press moves the image, in frame pixels. */
export const KEY_STEP = 8;
/** The side of the exported square, in pixels. */
export const EXPORT_SIZE = 1024;
/** The JPEG quality of the exported square. */
export const EXPORT_QUALITY = 0.9;

/**
 * `width`, `height` and `frame` must be more than 0: take them from a decoded bitmap and a frame
 * that has been measured on screen. A 0 would divide by zero and give NaN offsets.
 */
export type CropView = {
	/** The source image's size in pixels. More than 0. */
	width: number;
	height: number;
	/** The side of the square frame, in CSS pixels. More than 0. */
	frame: number;
	/** From `MIN_ZOOM` to `MAX_ZOOM`. */
	zoom: number;
	/** The image's top-left corner, in frame pixels from the frame's top-left corner. */
	x: number;
	y: number;
};

/** The part of the source the frame shows, in source pixels: always a square inside the source. */
export type SourceRect = { sx: number; sy: number; sw: number; sh: number };

/** The scale at zoom 1: the source's short side fits the frame. */
export function coverScale(width: number, height: number, frame: number): number {
	return frame / Math.min(width, height);
}

/** Frame pixels per source pixel at the view's zoom. */
export function scaleOf(view: CropView): number {
	return coverScale(view.width, view.height, view.frame) * view.zoom;
}

function clamp(value: number, low: number, high: number): number {
	return Math.min(high, Math.max(low, value));
}

/** The same view with its zoom in range and the image moved back over any blank edge. */
export function clampView(view: CropView): CropView {
	const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
	const scale = coverScale(view.width, view.height, view.frame) * zoom;
	return {
		...view,
		zoom,
		x: clamp(view.x, view.frame - view.width * scale, 0),
		y: clamp(view.y, view.frame - view.height * scale, 0)
	};
}

/** The first view of a source: zoom 1, centered. */
export function initialView(width: number, height: number, frame: number): CropView {
	const scale = coverScale(width, height, frame);
	return clampView({
		width,
		height,
		frame,
		zoom: MIN_ZOOM,
		x: (frame - width * scale) / 2,
		y: (frame - height * scale) / 2
	});
}

/** Move the image by `dx` and `dy` frame pixels, such as for a pointer drag. */
export function moveBy(view: CropView, dx: number, dy: number): CropView {
	return clampView({ ...view, x: view.x + dx, y: view.y + dy });
}

/** Zoom to `zoom` about the frame's center, so the point in the middle stays in the middle. */
export function zoomTo(view: CropView, zoom: number): CropView {
	const next = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
	const before = scaleOf(view);
	const after = coverScale(view.width, view.height, view.frame) * next;
	const middle = view.frame / 2;
	// The source point under the frame's center, in source pixels.
	const cx = (middle - view.x) / before;
	const cy = (middle - view.y) / before;
	return clampView({ ...view, zoom: next, x: middle - cx * after, y: middle - cy * after });
}

/**
 * Move the image one `step` for an arrow key: ArrowLeft moves it left, and so on. Null for any
 * other key, so the caller leaves that key alone.
 */
export function keyMove(view: CropView, key: string, step = KEY_STEP): CropView | null {
	switch (key) {
		case 'ArrowLeft':
			return moveBy(view, -step, 0);
		case 'ArrowRight':
			return moveBy(view, step, 0);
		case 'ArrowUp':
			return moveBy(view, 0, -step);
		case 'ArrowDown':
			return moveBy(view, 0, step);
		default:
			return null;
	}
}

/** The same crop of the source in a frame of another size, such as after a resize. */
export function resizeFrame(view: CropView, frame: number): CropView {
	const ratio = frame / view.frame;
	return clampView({ ...view, frame, x: view.x * ratio, y: view.y * ratio });
}

/**
 * The square of the source the frame shows, in source pixels. `sx` and `sy` are 0 or more and
 * the square ends inside the source, also when rounding would push it a hair past an edge.
 */
export function sourceRect(view: CropView): SourceRect {
	const scale = scaleOf(view);
	const side = Math.min(view.frame / scale, view.width, view.height);
	return {
		sx: clamp(-view.x / scale, 0, view.width - side),
		sy: clamp(-view.y / scale, 0, view.height - side),
		sw: side,
		sh: side
	};
}

/**
 * Draw the square the frame shows onto a `size` x `size` canvas and export it as a JPEG
 * (quality 0.9). Rejects when the browser cannot draw or encode it.
 */
export function cropToBlob(
	bitmap: CanvasImageSource,
	view: CropView,
	size = EXPORT_SIZE
): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const context = canvas.getContext('2d');
	if (!context) return Promise.reject(new Error('This browser cannot draw the picture.'));
	// A JPEG has no transparency: fill white first, or a PNG's or WebP's clear parts turn black.
	context.fillStyle = '#ffffff';
	context.fillRect(0, 0, size, size);
	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = 'high';
	const { sx, sy, sw, sh } = sourceRect(view);
	context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, size, size);
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (blob) resolve(blob);
				else reject(new Error('This browser cannot save the picture.'));
			},
			'image/jpeg',
			EXPORT_QUALITY
		);
	});
}
