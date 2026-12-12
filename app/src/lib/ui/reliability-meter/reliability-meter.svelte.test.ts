import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { LEVEL_LABELS, LEVEL_STEPS, ReliabilityMeter, type ReliabilityLevel } from './index.js';

const meter = () => page.getByRole('img', { name: /^Reliability: / });
const ring = () => meter().element().querySelector('svg');
const parts = () => [...meter().element().querySelectorAll<SVGPathElement>('svg path')];

describe('ReliabilityMeter', () => {
	it.each([
		['new', 'New', 1, 'stroke-warning'],
		['building', 'Building', 2, 'stroke-warning'],
		['reliable', 'Reliable', 3, 'stroke-confirmed']
	] as [ReliabilityLevel, string, number, string][])(
		'shows the %s level in words, in parts of a ring and in its name',
		async (level, word, filled, token) => {
			await render(ReliabilityMeter, { level });
			await expect.element(meter()).toHaveAccessibleName(`Reliability: ${word}`);
			await expect.element(meter()).toMatchTextContent(word);
			const all = parts();
			expect(all).toHaveLength(3);
			// The parts fill in order, from the top and clockwise.
			expect(all.map((part) => part.classList.contains(token))).toEqual(
				[1, 2, 3].map((step) => step <= filled)
			);
			expect(all.map((part) => part.classList.contains('stroke-line'))).toEqual(
				[1, 2, 3].map((step) => step > filled)
			);
		}
	);

	it('draws three equal parts around one ring, with a gap between them', async () => {
		await render(ReliabilityMeter, { level: 'building' });
		const all = parts();
		expect(all).toHaveLength(3);
		const { width, height } = ring()!.viewBox.baseVal;
		expect(width).toBe(height);
		const places = all.map((part) => {
			const length = part.getTotalLength();
			const middle = part.getPointAtLength(length / 2);
			const [x, y] = [middle.x - width / 2, middle.y - height / 2];
			return { length, radius: Math.hypot(x, y), angle: (Math.atan2(y, x) * 180) / Math.PI };
		});
		for (const place of places) {
			expect(place.length).toBeCloseTo(places[0].length, 1);
			expect(place.radius).toBeCloseTo(places[0].radius, 1);
			// A part stops short of a third of the way round, so the parts never touch.
			expect(place.length).toBeLessThan((2 * Math.PI * place.radius) / 3);
		}
		// From the top and clockwise: the middles sit at 60, 180 and 300 degrees past the top.
		expect(places.map((place) => Math.round((place.angle + 90 + 360) % 360))).toEqual([
			60, 180, 300
		]);
	});

	it('shows no number', async () => {
		await render(ReliabilityMeter, { level: 'building' });
		expect(meter().element().textContent).not.toMatch(/\d/);
	});

	it('names the three levels New, Building and Reliable, filling one, two and three parts', () => {
		expect(LEVEL_LABELS).toEqual({ new: 'New', building: 'Building', reliable: 'Reliable' });
		expect(LEVEL_STEPS).toEqual({ new: 1, building: 2, reliable: 3 });
	});

	it('hides the ring from assistive technology', async () => {
		await render(ReliabilityMeter, { level: 'reliable' });
		expect(ring()?.getAttribute('aria-hidden')).toBe('true');
	});
});
