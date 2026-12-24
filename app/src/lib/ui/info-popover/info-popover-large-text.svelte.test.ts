import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { InfoPopover, type InfoTerm } from './index.js';

// The popover's width is in rem, so with 200% text it is wider than a 320px phone (frontend#911).

const LABEL = 'About these ratings';
const TERMS: InfoTerm[] = ['One', 'Two'].map((term) => ({
	term,
	text: 'How much play a rating rests on, in a sentence that takes a few lines.'
}));

afterEach(async () => {
	await cleanup();
	document.documentElement.style.fontSize = '';
	await page.viewport(1280, 800);
});

async function open(fontSize: string): Promise<HTMLElement> {
	await page.viewport(320, 568);
	document.documentElement.style.fontSize = fontSize;
	await render(InfoPopover, { label: LABEL, terms: TERMS });
	(page.getByRole('button', { name: LABEL }).element() as HTMLElement).click();
	const popover = page.getByRole('dialog', { name: LABEL });
	await expect.element(popover).toBeVisible();
	return popover.element() as HTMLElement;
}

describe('InfoPopover on a 320px phone', () => {
	it('stays inside the screen with 200% text, and the page does not scroll sideways', async () => {
		const popover = await open('200%');
		await expect.poll(() => popover.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
		await expect.poll(() => popover.getBoundingClientRect().right).toBeLessThanOrEqual(320);
		const root = document.documentElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
		expect(popover.scrollWidth).toBeLessThanOrEqual(popover.clientWidth);
	});

	it('keeps its width at the default text size', async () => {
		const popover = await open('');
		await expect.poll(() => popover.offsetWidth).toBe(288);
	});
});
