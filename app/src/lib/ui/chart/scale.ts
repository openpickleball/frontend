/**
 * Scales for our own SVG charts. They place values on the page and never work out a rating or
 * any other value a chart shows: a chart plots what the backend sent.
 */

/** A linear map from `domain` onto `range`. An empty domain maps to the middle of the range. */
export function scaleLinear(
	[d0, d1]: readonly [number, number],
	[r0, r1]: readonly [number, number]
): (value: number) => number {
	if (d0 === d1) return () => (r0 + r1) / 2;
	return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

export type ValueAxis = { min: number; max: number; ticks: number[] };

/** The steps a rating axis may use: from 0.05 for a quiet history up to 5. */
export const RATING_STEPS: readonly number[] = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5];
const MAX_INTERVALS = 4;
/** Room for floating point error, such as 3.35 / 0.05 coming out just under 67. */
const EPSILON = 1e-9;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The value axis for the plotted values: the smallest step in `steps` that spans them in four
 * intervals or fewer, ends on that step, and is never a single line. A scale for drawing, not a
 * value to show. `steps` is smallest first; a count axis passes whole steps, such as [1, 2, 5, 10].
 */
export function valueAxis(
	values: readonly number[],
	steps: readonly number[] = RATING_STEPS
): ValueAxis {
	const low = Math.min(...values);
	const high = Math.max(...values);
	let step = steps[0];
	let min = low;
	let max = high;
	for (step of steps) {
		min = Math.floor(low / step + EPSILON) * step;
		max = Math.ceil(high / step - EPSILON) * step;
		if (max - min < step / 2) {
			min -= step;
			max += step;
		}
		if ((max - min) / step <= MAX_INTERVALS + EPSILON) break;
	}
	const count = Math.round((max - min) / step);
	const ticks = Array.from({ length: count + 1 }, (_, i) => round(min + i * step));
	return { min: round(min), max: round(max), ticks };
}

export type BandScale = {
	/** Where band `index` starts. */
	start: (index: number) => number;
	/** Where band `index`'s middle is, for its label or the pointer. */
	middle: (index: number) => number;
	/** The width of each band, the gap left out. */
	width: number;
};

/**
 * `count` equal bands across `range`, for bars side by side, with `gap` pixels between
 * neighbours and none at the ends. A band is never narrower than 1 pixel.
 */
export function scaleBand(count: number, [r0, r1]: readonly [number, number], gap = 0): BandScale {
	const bands = Math.max(count, 1);
	const width = Math.max(1, (r1 - r0 - gap * (bands - 1)) / bands);
	const start = (index: number) => r0 + index * (width + gap);
	return { start, middle: (index) => start(index) + width / 2, width };
}

/** Where a mark is: its x, or both x and y for a chart where marks can share an x. */
export type ChartPosition = number | { readonly x: number; readonly y: number };

/**
 * The index of the position in `positions` nearest `x`, or nearest the spot at `x` and `y` for
 * positions that have both. The first wins a tie. -1 when empty.
 */
export function nearestIndex(positions: readonly ChartPosition[], x: number, y = 0): number {
	const distance = (at: ChartPosition) =>
		typeof at === 'number' ? Math.abs(at - x) : Math.hypot(at.x - x, at.y - y);
	let best = -1;
	for (let i = 0; i < positions.length; i++) {
		if (best === -1 || distance(positions[i]) < distance(positions[best])) best = i;
	}
	return best;
}
