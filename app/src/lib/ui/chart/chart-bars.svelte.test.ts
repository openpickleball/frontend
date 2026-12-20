import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import Fixture from './chart-bars-fixture.test.svelte';

const BARS = [
	{ label: 'Sep', value: 3 },
	{ label: 'Oct', value: 0 },
	{ label: 'Nov', value: 7, tone: 'subtle' as const },
	{ label: 'Dec', value: 1 }
];

const chart = () => page.getByTestId('bar-chart');
const rects = (index: number) => [
	...page.getByTestId('bar').nth(index).element().querySelectorAll('rect')
];

describe('bars on the shared chart parts', () => {
	it('draws one bar per value, from the base, in its tone', async () => {
		await render(Fixture, { bars: BARS });
		await expect.element(chart().getByRole('group', { name: 'Matches by month' })).toBeVisible();
		await expect
			.element(chart().element().querySelector('figcaption'))
			.toHaveTextContent('Made-up matches by month, 4 months.');
		const [sep] = rects(0);
		expect(sep.classList.contains('fill-secondary')).toBe(true);
		expect(sep.classList.contains('stroke-primary')).toBe(true);
		expect(rects(2)[0].classList.contains('fill-faint')).toBe(true);
		// Every bar stands on the same base line.
		const base = (rect: Element) =>
			Number(rect.getAttribute('y')) + Number(rect.getAttribute('height'));
		expect(base(rects(0)[0])).toBeCloseTo(base(rects(2)[0]));
		expect(Number(rects(2)[0].getAttribute('height'))).toBeGreaterThan(
			Number(sep.getAttribute('height'))
		);
		// A bar of 0 draws nothing; its name still says 0.
		expect(rects(1)).toHaveLength(0);
		await expect.element(page.getByRole('link', { name: 'Oct: 0' })).toBeInTheDocument();
	});

	it('draws a small value at least 2px tall', async () => {
		await render(Fixture, {
			bars: [
				{ label: 'Jan', value: 1 },
				{ label: 'Feb', value: 1000 }
			]
		});
		expect(Number(rects(0)[0].getAttribute('height'))).toBeGreaterThanOrEqual(2);
	});

	it('moves through the bars with one tab stop, a ring and a tooltip', async () => {
		await render(Fixture, { bars: BARS });
		const bars = page.getByTestId('bar');
		expect(bars.elements().map((bar) => bar.getAttribute('tabindex'))).toEqual([
			'-1',
			'-1',
			'-1',
			'0'
		]);
		await userEvent.tab();
		await expect.element(bars.nth(3)).toHaveFocus();
		await expect.element(page.getByTestId('chart-tooltip')).toHaveTextContent('Dec: 1');
		expect(rects(3)).toHaveLength(2);
		await userEvent.keyboard('{Home}');
		await expect.element(bars.nth(0)).toHaveFocus();
		await expect.element(page.getByTestId('chart-tooltip')).toHaveTextContent('Sep: 3');
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		await expect.element(bars.nth(2)).toHaveFocus();
		expect(bars.elements().map((bar) => bar.getAttribute('tabindex'))).toEqual([
			'-1',
			'-1',
			'0',
			'-1'
		]);
		// The tooltip is hidden from screen readers: the bar's name says the same.
		await expect.element(page.getByTestId('chart-tooltip')).toHaveAttribute('aria-hidden', 'true');
	});

	it('follows the pointer to the nearest bar, and clears when it leaves', async () => {
		await render(Fixture, { bars: BARS });
		await userEvent.hover(page.getByTestId('bar').nth(2));
		await expect.element(page.getByTestId('chart-tooltip')).toHaveTextContent('Nov: 7');
		await userEvent.unhover(chart());
		await expect.element(page.getByTestId('chart-tooltip')).not.toBeInTheDocument();
	});
});
