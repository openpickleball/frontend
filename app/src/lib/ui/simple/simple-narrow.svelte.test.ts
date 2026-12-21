import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-narrow-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('the large parts at 200% text on a 320px phone', () => {
	it('break a long word instead of scrolling sideways', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(Fixture);
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeVisible();
		// Measure the app's font, not the fallback: Instrument Sans swaps in when it loads.
		await document.fonts.load('400 1em "Instrument Sans"');
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		expect(document.fonts.check('600 1em "Instrument Sans"')).toBe(true);
		expect(getComputedStyle(page.getByTestId('frame').element()).fontFamily).toMatch(
			/^"?Instrument Sans/
		);
		const frame = page.getByTestId('frame').element();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
	});
});
