import { describe, expect, it } from 'vitest';
import { ChartPointer } from './pointer.svelte.js';
import { nearestIndex } from './scale.js';

// Two marks at one x, as two matches of one day are, and one further along (frontend#920).
const MARKS = [
	{ x: 10, y: 20 },
	{ x: 10, y: 80 },
	{ x: 30, y: 50 }
];

describe('nearestIndex with marks placed in x and y', () => {
	it('finds the nearest in both directions, the first on a tie', () => {
		expect(nearestIndex(MARKS, 12, 25)).toBe(0);
		expect(nearestIndex(MARKS, 12, 70)).toBe(1);
		expect(nearestIndex(MARKS, 24, 48)).toBe(2);
		expect(nearestIndex(MARKS, 10, 50)).toBe(2);
		expect(nearestIndex([MARKS[0], MARKS[1]], 10, 50)).toBe(0);
		expect(nearestIndex([], 5, 5)).toBe(-1);
	});
});

describe('ChartPointer', () => {
	/** A pointer at `x` and `y` in a chart whose SVG starts 100px across and 200px down the window. */
	const at = (x: number, y: number) =>
		({
			currentTarget: { getBoundingClientRect: () => ({ left: 100, top: 200 }) },
			clientX: 100 + x,
			clientY: 200 + y
		}) as unknown as PointerEvent;

	it('follows marks placed in x and y in both directions', () => {
		const pointer = new ChartPointer(() => MARKS);
		pointer.move(at(12, 25));
		expect(pointer.hovered).toBe(0);
		pointer.move(at(12, 70));
		expect(pointer.hovered).toBe(1);
	});

	it('follows marks placed by x alone whatever the height', () => {
		const pointer = new ChartPointer(() => [10, 30]);
		pointer.move(at(12, 25));
		expect(pointer.hovered).toBe(0);
		pointer.move(at(12, 900));
		expect(pointer.hovered).toBe(0);
	});
});
