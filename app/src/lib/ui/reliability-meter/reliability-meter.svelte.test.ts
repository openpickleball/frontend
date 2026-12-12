import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { LEVEL_LABELS, LEVEL_STEPS, ReliabilityMeter, type ReliabilityLevel } from './index.js';

const meter = () => page.getByRole('img', { name: /^Reliability: / });
const steps = () => [...meter().element().querySelectorAll('[aria-hidden="true"] > span')];

describe('ReliabilityMeter', () => {
	it.each([
		['new', 'New', 1, 'bg-warning'],
		['building', 'Building', 2, 'bg-warning'],
		['reliable', 'Reliable', 3, 'bg-confirmed']
	] as [ReliabilityLevel, string, number, string][])(
		'shows the %s level in words, in steps and in its name',
		async (level, word, filled, token) => {
			await render(ReliabilityMeter, { level });
			await expect.element(meter()).toHaveAccessibleName(`Reliability: ${word}`);
			await expect.element(meter()).toMatchTextContent(word);
			const all = steps();
			expect(all).toHaveLength(3);
			expect(all.filter((s) => s.classList.contains(token))).toHaveLength(filled);
			expect(all.filter((s) => s.classList.contains('bg-line'))).toHaveLength(3 - filled);
		}
	);

	it('shows no number', async () => {
		await render(ReliabilityMeter, { level: 'building' });
		expect(meter().element().textContent).not.toMatch(/\d/);
	});

	it('names the three levels New, Building and Reliable, filling one, two and three steps', () => {
		expect(LEVEL_LABELS).toEqual({ new: 'New', building: 'Building', reliable: 'Reliable' });
		expect(LEVEL_STEPS).toEqual({ new: 1, building: 2, reliable: 3 });
	});

	it('hides the steps from assistive technology', async () => {
		await render(ReliabilityMeter, { level: 'reliable' });
		expect(meter().element().querySelector('[aria-hidden="true"]')).not.toBeNull();
	});
});
