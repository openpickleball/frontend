/**
 * The Home note on a 320px phone (frontend#764): at 200% text its buttons wrap inside the column
 * instead of scrolling the page sideways, and each stays at least 44px high.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-view-note-narrow-fixture.test.svelte';

// The note's choice is read when its module loads, and other files' tests may have turned Simple
// view on in this browser, which stores it. Clear it before anything imports the store.
vi.hoisted(() => localStorage.removeItem('simple-view-note'));

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: true, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

describe('the Simple view note on a 320px phone', () => {
	it.each(['100%', '200%'])('fits the column at %s text', async (size) => {
		document.documentElement.style.fontSize = size;
		await render(Fixture);
		await expect.element(page.getByRole('button', { name: 'No thanks' })).toBeVisible();
		await document.fonts.load('600 1em "Instrument Sans"');
		await document.fonts.ready;
		const frame = page.getByTestId('frame').element() as HTMLElement;
		const right = frame.getBoundingClientRect().right;
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(280);
		for (const button of frame.querySelectorAll('button')) {
			expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		}
	});
});
