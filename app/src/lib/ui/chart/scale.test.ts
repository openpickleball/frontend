import { describe, expect, it } from 'vitest';
import { roveKey } from './roving.svelte.js';
import { nearestIndex, scaleBand, valueAxis } from './scale.js';

describe('valueAxis', () => {
	it('takes whole steps for a count axis', () => {
		expect(valueAxis([0, 3, 7], [1, 2, 5, 10])).toEqual({ min: 0, max: 8, ticks: [0, 2, 4, 6, 8] });
	});
});

describe('scaleBand', () => {
	it('splits the range into equal bands with gaps between them only', () => {
		const band = scaleBand(4, [0, 100], 4);
		expect(band.width).toBe(22);
		expect([0, 1, 2, 3].map(band.start)).toEqual([0, 26, 52, 78]);
		expect(band.start(3) + band.width).toBe(100);
		expect(band.middle(1)).toBe(37);
	});

	it('gives one band the whole range, and never a band under a pixel', () => {
		expect(scaleBand(1, [10, 50]).width).toBe(40);
		expect(scaleBand(0, [10, 50]).width).toBe(40);
		expect(scaleBand(100, [0, 50], 4).width).toBe(1);
	});
});

describe('nearestIndex', () => {
	it('finds the nearest position, the first on a tie', () => {
		expect(nearestIndex([10, 20, 30], 24)).toBe(1);
		expect(nearestIndex([10, 20, 30], 25)).toBe(1);
		expect(nearestIndex([10, 20, 30], 99)).toBe(2);
		expect(nearestIndex([], 5)).toBe(-1);
	});
});

describe('roveKey', () => {
	const stops = [1, 4, 6];

	it('moves to the next or the one before, and stops at the ends', () => {
		expect(roveKey('ArrowRight', stops, 4)).toBe(6);
		expect(roveKey('ArrowUp', stops, 6)).toBe(6);
		expect(roveKey('ArrowLeft', stops, 4)).toBe(1);
		expect(roveKey('ArrowDown', stops, 1)).toBe(1);
	});

	it('goes to the first or last with Home and End, and ignores other keys', () => {
		expect(roveKey('Home', stops, 6)).toBe(1);
		expect(roveKey('End', stops, 1)).toBe(6);
		expect(roveKey('Enter', stops, 1)).toBeUndefined();
		expect(roveKey('Tab', stops, 1)).toBeUndefined();
	});
});
