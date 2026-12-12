import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { InfoPopover, type InfoTerm } from './index.js';

// On a short phone a long popover is capped at the room it has and scrolls, so all of it can be
// read (frontend#562). A popover that fits still scrolls the page to open below its button.

const LABEL = 'About these ratings';
const SENTENCE = 'How much play a rating rests on, in a sentence that takes a few lines. ';
const LONG: InfoTerm[] = ['One', 'Two', 'Three', 'Four'].map((term) => ({
	term,
	text: SENTENCE.repeat(2)
}));
const SHORT: InfoTerm[] = [{ term: 'One', text: SENTENCE }];

afterEach(() => window.scrollTo(0, 0));

/** Opens the popover from a button `above` pixels down a page that can scroll further. */
async function open(terms: InfoTerm[], above: number): Promise<HTMLElement> {
	const screen = await render(InfoPopover, { label: LABEL, terms });
	const root = screen.container as HTMLElement;
	root.style.paddingTop = `${above}px`;
	root.style.paddingBottom = '800px';
	root.style.paddingLeft = '100px';
	(page.getByRole('button', { name: LABEL }).element() as HTMLElement).click();
	const popover = page.getByRole('dialog', { name: LABEL });
	await expect.element(popover).toBeVisible();
	return popover.element() as HTMLElement;
}

const onScreen = (element: HTMLElement) => {
	const box = element.getBoundingClientRect();
	return (
		box.top >= 0 &&
		box.left >= 0 &&
		box.bottom <= window.innerHeight &&
		box.right <= window.innerWidth
	);
};

describe.each([
	[320, 480],
	[667, 375]
])('InfoPopover at %ix%i', (width, height) => {
	it('keeps a long popover on the screen, and the keyboard scrolls to its last line', async () => {
		await page.viewport(width, height);
		const popover = await open(LONG, 200);
		await expect.poll(() => onScreen(popover)).toBe(true);
		const last = popover.querySelector<HTMLElement>('div:last-child > dd')!;
		expect(onScreen(last)).toBe(false);
		await expect.poll(() => popover.contains(document.activeElement)).toBe(true);
		await userEvent.keyboard('{End}');
		await expect
			.poll(() => last.getBoundingClientRect().bottom <= popover.getBoundingClientRect().bottom)
			.toBe(true);
		expect(onScreen(popover)).toBe(true);
	});

	it('scrolls the page so a popover that fits opens whole, below its button', async () => {
		await page.viewport(width, height);
		const popover = await open(SHORT, height - 60);
		await expect.poll(() => popover.getAttribute('data-side')).toBe('bottom');
		await expect.poll(() => onScreen(popover)).toBe(true);
		expect(window.scrollY).toBeGreaterThan(0);
		expect(popover.scrollHeight).toBeLessThanOrEqual(popover.clientHeight);
	});
});
