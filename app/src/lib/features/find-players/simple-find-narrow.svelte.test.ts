import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-find-narrow-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('Find a player in Simple view at 200% text on a 320px phone', () => {
	it('wraps the field, the button and a long result instead of scrolling sideways', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(Fixture);
		await expect.element(page.getByRole('heading', { level: 2 })).toBeVisible();
		await document.fonts.load('400 1em "Instrument Sans"');
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		const frame = page.getByTestId('frame').element();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
		// Every button and link is at least 44px tall to tap.
		for (const target of frame.querySelectorAll('a, button, input')) {
			expect(target.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		}
	});
});
