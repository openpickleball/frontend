import { describe, expect, it } from 'vitest';
import {
	KEY_STEP,
	MAX_ZOOM,
	MIN_ZOOM,
	clampView,
	coverScale,
	initialView,
	keyMove,
	moveBy,
	resizeFrame,
	scaleOf,
	sourceRect,
	zoomTo,
	type CropView
} from './picture-crop.js';

const FRAME = 256;

/** The frame is covered: the image reaches every edge of it. */
function covers(view: CropView): boolean {
	const scale = scaleOf(view);
	const right = view.x + view.width * scale;
	const bottom = view.y + view.height * scale;
	const slack = 1e-9;
	return (
		view.x <= slack &&
		view.y <= slack &&
		right >= view.frame - slack &&
		bottom >= view.frame - slack
	);
}

/** Each side of a source rectangle is close to the one expected. */
function near(rect: ReturnType<typeof sourceRect>, expected: ReturnType<typeof sourceRect>): void {
	expect(rect.sx).toBeCloseTo(expected.sx);
	expect(rect.sy).toBeCloseTo(expected.sy);
	expect(rect.sw).toBeCloseTo(expected.sw);
	expect(rect.sh).toBeCloseTo(expected.sh);
}

/** The source rectangle lies inside the source and is square. */
function inside(view: CropView): void {
	const { sx, sy, sw, sh } = sourceRect(view);
	expect(sx).toBeGreaterThanOrEqual(0);
	expect(sy).toBeGreaterThanOrEqual(0);
	expect(sx + sw).toBeLessThanOrEqual(view.width);
	expect(sy + sh).toBeLessThanOrEqual(view.height);
	expect(sw).toBeCloseTo(sh, 9);
	expect(sw).toBeGreaterThan(0);
}

describe('coverScale', () => {
	it('fits the short side of the source to the frame', () => {
		expect(coverScale(2000, 1000, FRAME)).toBeCloseTo(FRAME / 1000);
		expect(coverScale(1000, 3000, FRAME)).toBeCloseTo(FRAME / 1000);
		expect(coverScale(200, 200, FRAME)).toBeCloseTo(FRAME / 200);
	});
});

describe('initialView', () => {
	it('starts at 1x with a landscape source centered', () => {
		const view = initialView(2000, 1000, FRAME);
		expect(view.zoom).toBe(MIN_ZOOM);
		expect(view.y).toBeCloseTo(0);
		// The image is 512 wide in the frame, so 128 hangs off each side.
		expect(view.x).toBeCloseTo(-128);
		expect(covers(view)).toBe(true);
		near(sourceRect(view), { sx: 500, sy: 0, sw: 1000, sh: 1000 });
	});

	it('starts at 1x with a portrait source centered', () => {
		const view = initialView(1000, 3000, FRAME);
		expect(view.x).toBeCloseTo(0);
		expect(view.y).toBeCloseTo(-256);
		near(sourceRect(view), { sx: 0, sy: 1000, sw: 1000, sh: 1000 });
	});

	it('covers the frame with a square source smaller than the export', () => {
		const view = initialView(300, 300, FRAME);
		expect(covers(view)).toBe(true);
		near(sourceRect(view), { sx: 0, sy: 0, sw: 300, sh: 300 });
	});
});

describe('moveBy', () => {
	it('moves the image inside the edges', () => {
		const view = moveBy(initialView(2000, 1000, FRAME), 50, 0);
		expect(view.x).toBeCloseTo(-78);
		expect(covers(view)).toBe(true);
	});

	it('stops at the left edge of the image when dragged right past it', () => {
		const view = moveBy(initialView(2000, 1000, FRAME), 10_000, 0);
		expect(view.x).toBe(0);
		expect(sourceRect(view).sx).toBe(0);
		inside(view);
	});

	it('stops at the right edge of the image when dragged left past it', () => {
		const view = moveBy(initialView(2000, 1000, FRAME), -10_000, 0);
		expect(view.x).toBeCloseTo(FRAME - 512);
		const rect = sourceRect(view);
		expect(rect.sx + rect.sw).toBeCloseTo(2000);
		inside(view);
	});

	it('stops at the top edge when dragged down past it', () => {
		const view = moveBy(initialView(1000, 3000, FRAME), 0, 10_000);
		expect(view.y).toBe(0);
		expect(sourceRect(view).sy).toBe(0);
		inside(view);
	});

	it('stops at the bottom edge when dragged up past it', () => {
		const view = moveBy(initialView(1000, 3000, FRAME), 0, -10_000);
		const rect = sourceRect(view);
		expect(rect.sy + rect.sh).toBeCloseTo(3000);
		inside(view);
	});

	it('cannot move a square source at 1x at all', () => {
		const start = initialView(300, 300, FRAME);
		const view = moveBy(start, 40, -40);
		expect([view.x, view.y]).toEqual([0, 0]);
	});
});

describe('zoomTo', () => {
	it('zooms about the frame center', () => {
		const start = initialView(2000, 1000, FRAME);
		const before = sourceRect(start);
		const view = zoomTo(start, 2);
		const after = sourceRect(view);
		expect(view.zoom).toBe(2);
		expect(after.sw).toBeCloseTo(before.sw / 2);
		// The middle of the crop stays the same point of the source.
		expect(after.sx + after.sw / 2).toBeCloseTo(before.sx + before.sw / 2);
		expect(after.sy + after.sh / 2).toBeCloseTo(before.sy + before.sh / 2);
	});

	it('goes no lower than 1x', () => {
		const view = zoomTo(initialView(2000, 1000, FRAME), 0.25);
		expect(view.zoom).toBe(MIN_ZOOM);
		expect(covers(view)).toBe(true);
	});

	it('goes no higher than 4x', () => {
		const view = zoomTo(initialView(2000, 1000, FRAME), 10);
		expect(view.zoom).toBe(MAX_ZOOM);
		expect(sourceRect(view).sw).toBeCloseTo(250);
		inside(view);
	});

	it('pulls the image back over the frame when zooming out near an edge', () => {
		let view = zoomTo(initialView(2000, 1000, FRAME), 4);
		view = moveBy(view, 10_000, 10_000);
		expect([view.x, view.y]).toEqual([0, 0]);
		view = moveBy(view, -10_000, -10_000);
		view = zoomTo(view, 1);
		expect(covers(view)).toBe(true);
		inside(view);
		const rect = sourceRect(view);
		expect(rect.sx + rect.sw).toBeCloseTo(2000);
		expect(rect.sy + rect.sh).toBeCloseTo(1000);
	});

	it('crops a small source at 4x to a quarter of its short side', () => {
		const view = zoomTo(initialView(300, 200, FRAME), MAX_ZOOM);
		const rect = sourceRect(view);
		expect(rect.sw).toBeCloseTo(50);
		inside(view);
	});
});

describe('keyMove', () => {
	it('moves the image one step per arrow key', () => {
		const start = zoomTo(initialView(2000, 1000, FRAME), 2);
		expect(keyMove(start, 'ArrowLeft')?.x).toBeCloseTo(start.x - KEY_STEP);
		expect(keyMove(start, 'ArrowRight')?.x).toBeCloseTo(start.x + KEY_STEP);
		expect(keyMove(start, 'ArrowUp')?.y).toBeCloseTo(start.y - KEY_STEP);
		expect(keyMove(start, 'ArrowDown')?.y).toBeCloseTo(start.y + KEY_STEP);
	});

	it('stays inside the edges', () => {
		let view = initialView(1000, 3000, FRAME);
		for (let press = 0; press < 200; press++) view = keyMove(view, 'ArrowDown') ?? view;
		expect(view.y).toBe(0);
		inside(view);
	});

	it('ignores any other key', () => {
		expect(keyMove(initialView(2000, 1000, FRAME), 'Enter')).toBeNull();
	});
});

describe('clampView', () => {
	it('mends a view with a blank edge and a zoom out of range', () => {
		const view = clampView({ width: 2000, height: 1000, frame: FRAME, zoom: 9, x: 40, y: -9999 });
		expect(view.zoom).toBe(MAX_ZOOM);
		expect(covers(view)).toBe(true);
		inside(view);
	});
});

describe('resizeFrame', () => {
	it('keeps the same crop of the source in a frame of another size', () => {
		const start = moveBy(zoomTo(initialView(2000, 1000, FRAME), 3), 30, -20);
		const view = resizeFrame(start, 320);
		expect(view.frame).toBe(320);
		const before = sourceRect(start);
		const after = sourceRect(view);
		expect(after.sx).toBeCloseTo(before.sx);
		expect(after.sy).toBeCloseTo(before.sy);
		expect(after.sw).toBeCloseTo(before.sw);
	});
});

describe('sourceRect', () => {
	it('stays inside the source for every zoom and edge, portrait and landscape', () => {
		const sources: [number, number][] = [
			[4032, 3024],
			[3024, 4032],
			[640, 480],
			[333, 777],
			[100, 100]
		];
		const moves: [number, number][] = [
			[10_000, 0],
			[-10_000, 0],
			[0, 10_000],
			[0, -10_000],
			[10_000, 10_000],
			[-10_000, -10_000]
		];
		for (const [width, height] of sources) {
			for (const zoom of [1, 1.37, 2, 3.3, 4]) {
				for (const [dx, dy] of moves) {
					inside(moveBy(zoomTo(initialView(width, height, FRAME), zoom), dx, dy));
				}
			}
		}
	});
});
