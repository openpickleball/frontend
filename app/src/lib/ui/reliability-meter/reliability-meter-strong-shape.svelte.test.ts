import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the ring's colors need the app styles
import { ReliabilityMeter } from './index.js';

// A strong ring's empty parts in `faint` are 1.14 to 1 against `warning` in the light theme, so
// color alone would not tell a filled part from an empty one in grayscale (frontend#764). The
// empty parts are thinner, on the same ring.
const widths = () =>
	[
		...page
			.getByRole('img', { name: /^Reliability: / })
			.element()
			.querySelectorAll<SVGPathElement>('svg path')
	].map((part) => Number(part.getAttribute('stroke-width')));

describe('the shape of a strong ReliabilityMeter', () => {
	it('draws the empty parts thinner than the filled ones', async () => {
		await render(ReliabilityMeter, { level: 'new', strong: true });
		const [filled, ...empty] = widths();
		expect(filled).toBe(4);
		for (const width of empty) {
			expect(width).toBeGreaterThan(0);
			expect(width).toBeLessThanOrEqual(filled / 2);
		}
	});

	it('keeps every part of a full strong ring at the full width', async () => {
		await render(ReliabilityMeter, { level: 'reliable', strong: true });
		expect(widths()).toEqual([4, 4, 4]);
	});

	it('keeps the standard ring at one width', async () => {
		await render(ReliabilityMeter, { level: 'new' });
		expect(widths()).toEqual([4, 4, 4]);
	});
});
