import { expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import ChartPoint from './chart-point.svelte';

// A mark's shape (frontend#920): results that differ by more than their color.

/** The drawn mark, without its target and its active ring. */
async function drawn(
	props: Partial<{ shape: 'dot' | 'square' | 'dash'; hollow: boolean; small: boolean }>
) {
	await cleanup();
	const { container } = await render(ChartPoint, { x: 50, y: 40, ...props });
	return [...container.querySelectorAll('circle:not([r="12"]), rect')].map((mark) => ({
		tag: mark.tagName,
		classes: mark.getAttribute('class'),
		// The middle of the mark.
		x: Number(mark.getAttribute('cx') ?? Number(mark.getAttribute('x')) + size(mark, 'width') / 2),
		y: Number(mark.getAttribute('cy') ?? Number(mark.getAttribute('y')) + size(mark, 'height') / 2),
		wide: size(mark, 'width') > size(mark, 'height')
	}));
}
const size = (mark: Element, side: string) => Number(mark.getAttribute(side));

it('is a dot when no shape is given', async () => {
	expect(await drawn({})).toMatchObject([{ tag: 'circle', x: 50, y: 40 }]);
});

it('draws a square, hollow or filled, around the same middle', async () => {
	const [filled] = await drawn({ shape: 'square' });
	expect(filled).toMatchObject({ tag: 'rect', x: 50, y: 40, wide: false });
	expect(filled.classes).toContain('fill-secondary');
	const [hollow] = await drawn({ shape: 'square', hollow: true });
	expect(hollow).toMatchObject({ tag: 'rect', x: 50, y: 40, wide: false });
	expect(hollow.classes).toContain('fill-primary');
	expect(hollow.classes).toContain('stroke-secondary');
});

it('draws a dash, wider than it is high', async () => {
	expect(await drawn({ shape: 'dash' })).toMatchObject([{ tag: 'rect', x: 50, y: 40, wide: true }]);
});

it('draws a small mark at three quarters of the size, with as large a target', async () => {
	const { container } = await render(ChartPoint, { x: 50, y: 40, small: true });
	expect(
		[...container.querySelectorAll('circle')].map((circle) => circle.getAttribute('r'))
	).toEqual(['12', '3']);
	const [square] = await drawn({ shape: 'square', small: true });
	expect(square).toMatchObject({ x: 50, y: 40, wide: false });
});
