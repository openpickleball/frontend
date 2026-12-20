import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './simple-words-fixture.test.svelte';

afterEach(() => {
	document.documentElement.style.fontSize = '';
});

/** The words of `text` inside `root` that the browser draws on more than one line. */
function splitWords(root: Element, text: string): string[] {
	const node = [...root.querySelectorAll('*')]
		.flatMap((element) => [...element.childNodes])
		.find((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim() === text);
	if (!node) throw new Error(`No text "${text}"`);
	const split: string[] = [];
	const content = node.textContent ?? '';
	for (const match of content.matchAll(/\S+/g)) {
		const range = document.createRange();
		range.setStart(node, match.index);
		range.setEnd(node, match.index + match[0].length);
		// A word on one line has one box. A word broken across lines has one box per line.
		if (range.getClientRects().length !== 1) split.push(match[0]);
	}
	return split;
}

describe('the large parts at 200% text on a 320px phone', () => {
	it('keep each short word on one line, inside the frame', async () => {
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
		for (const label of ['Back to Home', 'Use the standard view', 'Doubles']) {
			expect(splitWords(frame, label), label).toEqual([]);
		}
		const wide = [...frame.querySelectorAll('*')].filter(
			(element) => element.getBoundingClientRect().right > frame.getBoundingClientRect().right + 1
		);
		expect(wide.map((element) => element.outerHTML.slice(0, 80))).toEqual([]);
		expect(frame.scrollWidth).toBeLessThanOrEqual(320);
	});
});
