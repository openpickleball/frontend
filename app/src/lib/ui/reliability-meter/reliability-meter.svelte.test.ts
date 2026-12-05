import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { RELIABLE_FROM, ReliabilityMeter, isReliable } from './index.js';

const meter = () => page.getByRole('img', { name: /^Reliability / });
const fill = () => meter().element().querySelector<SVGRectElement>('[data-testid="meter-fill"]')!;

describe('ReliabilityMeter', () => {
	it('counts 60 or more as reliable, after rounding once, from one constant', () => {
		expect(RELIABLE_FROM).toBe(60);
		expect([0, 59, 59.4, 59.5, 59.6, 60, 60.1, 100].map(isReliable)).toEqual([
			false,
			false,
			false,
			true,
			true,
			true,
			true,
			true
		]);
	});

	it.each([
		[59, 'Reliability 59 out of 100, not yet reliable', 'Not yet reliable', 'fill-warning', 59],
		[59.4, 'Reliability 59 out of 100, not yet reliable', 'Not yet reliable', 'fill-warning', 59],
		[59.6, 'Reliability 60 out of 100, reliable', 'Reliable', 'fill-confirmed', 60],
		[60, 'Reliability 60 out of 100, reliable', 'Reliable', 'fill-confirmed', 60],
		[60.4, 'Reliability 60 out of 100, reliable', 'Reliable', 'fill-confirmed', 60],
		[0, 'Reliability 0 out of 100, not yet reliable', 'Not yet reliable', 'fill-warning', 0],
		[100, 'Reliability 100 out of 100, reliable', 'Reliable', 'fill-confirmed', 100]
	])(
		'shows %s rounded once, in the number, the level and the fill',
		async (value, name, level, token, width) => {
			await render(ReliabilityMeter, { value });
			await expect.element(meter()).toHaveAccessibleName(name);
			await expect.element(meter()).toMatchTextContent(level);
			await expect.element(meter()).toMatchTextContent(String(width));
			expect(fill().getAttribute('width')).toBe(`${width}%`);
			expect(fill().classList.contains(token)).toBe(true);
		}
	);

	it('uses the constant for its level, not a number of its own', async () => {
		await render(ReliabilityMeter, { value: RELIABLE_FROM });
		await expect.element(meter()).toHaveAccessibleName(/, reliable$/);
	});

	it('draws a value past either end at the end, and says it as sent', async () => {
		await render(ReliabilityMeter, { value: 104 });
		await expect.element(meter()).toHaveAccessibleName('Reliability 104 out of 100, reliable');
		expect(fill().getAttribute('width')).toBe('100%');
	});

	it('draws a value below 0 empty, and says it as sent', async () => {
		await render(ReliabilityMeter, { value: -2.6 });
		await expect
			.element(meter())
			.toHaveAccessibleName('Reliability -3 out of 100, not yet reliable');
		expect(fill().getAttribute('width')).toBe('0%');
	});

	it('hides the bar itself from assistive technology', async () => {
		await render(ReliabilityMeter, { value: 63 });
		expect(meter().element().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
	});
});
