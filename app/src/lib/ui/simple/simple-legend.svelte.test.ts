import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-legend-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('a choices legend at 200% text on a 320px phone', () => {
	it('breaks a word wider than the phone instead of scrolling sideways', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(Fixture);
		await expect.element(page.getByRole('group', { name: 'Recommendations' })).toBeVisible();
		// Measure the app's font, not the fallback: Instrument Sans swaps in when it loads.
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		expect(document.fonts.check('600 1em "Instrument Sans"')).toBe(true);
		// The word alone is wider than the phone's column, or this test would show nothing.
		const probe = document.createElement('span');
		probe.className = 'font-body text-simple font-semibold whitespace-nowrap';
		probe.textContent = 'Recommendations';
		document.body.append(probe);
		expect(probe.getBoundingClientRect().width).toBeGreaterThan(280);
		probe.remove();
		const frame = page.getByTestId('frame').element();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
	});
});
