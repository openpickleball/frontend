import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-help-narrow-fixture.test.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('Get help at 200% text on a 320px phone', () => {
	it('wraps the address, the buttons, the error and the answers instead of scrolling sideways', async () => {
		document.documentElement.style.fontSize = '200%';
		// A refused copy, so the error under the buttons is measured too.
		await render(Fixture, { copyText: async () => Promise.reject(new Error('Denied')) });
		await page.getByRole('button', { name: 'Copy the email address', exact: true }).click();
		await expect
			.element(page.getByText("We couldn't copy the address. Write it down instead."))
			.toBeVisible();
		await document.fonts.load('400 1em "Instrument Sans"');
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		const frame = page.getByTestId('frame').element();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
		for (const target of frame.querySelectorAll('a, button')) {
			expect(target.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		}
	});
});
