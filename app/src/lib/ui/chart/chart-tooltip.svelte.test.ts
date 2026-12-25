import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import Fixture from './chart-tooltip-fixture.test.svelte';

// Where the shared tooltip sits, in a made-up chart 200px tall.

beforeEach(() => {
	document.body.style.margin = '0';
	document.body.style.width = '300px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

/** The box's distance to the top and to the bottom of the chart. */
async function place(y?: number) {
	await render(Fixture, { x: 150, y });
	await expect.element(page.getByTestId('chart-tooltip')).toBeVisible();
	const box = page.getByTestId('chart-tooltip').element().getBoundingClientRect();
	const svg = page.getByTestId('chart').element().querySelector('svg')!.getBoundingClientRect();
	return { top: box.top - svg.top, bottom: svg.bottom - box.bottom };
}

it('sits at the top without y', async () => {
	expect((await place()).top).toBe(0);
});

it.each([
	['at the bottom', 'the upper half', 20, 'bottom'],
	['at the bottom', 'the middle', 100, 'bottom'],
	['at the top', 'the lower half', 180, 'top']
] as const)('sits %s for a mark in %s', async (_, _half, y, side) => {
	expect((await place(y))[side]).toBe(0);
});
