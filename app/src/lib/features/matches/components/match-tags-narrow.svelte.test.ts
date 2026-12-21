/**
 * A match's tag on a 320px phone (frontend#764): at 200% text a long tag, such as "Needs your vouch"
 * at the top of a held match's page, wraps inside the column instead of scrolling the page
 * sideways. At 100% each tag stays on one line, as before.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './match-tags-narrow-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

async function open(): Promise<HTMLElement> {
	await render(Fixture);
	await expect.element(page.getByText('Needs your vouch', { exact: true })).toBeVisible();
	await document.fonts.load('500 1em "Instrument Sans"');
	await document.fonts.ready;
	return page.getByTestId('frame').element() as HTMLElement;
}

const badges = () => [...document.querySelectorAll<HTMLElement>('[data-slot="badge"]')];

describe('match tags on a 320px phone', () => {
	it('wrap inside the column at 200% text', async () => {
		document.documentElement.style.fontSize = '200%';
		const frame = await open();
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(280);
	});

	it('stay on one line at 100% text', async () => {
		await open();
		expect(badges()).toHaveLength(4);
		for (const badge of badges()) {
			expect(badge.getBoundingClientRect().height).toBe(24);
		}
	});
});
