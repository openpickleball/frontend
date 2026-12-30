/** A toast whose text takes more lines while a pointer is over it, as when the font loads late (frontend#960). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { Toaster } from './index.js';
import { allGone, stopped } from './testing.js';

const LONG = 'Your match was sent. The other team gets a notice and can check the score.';

const toasts = () => [...document.querySelectorAll<HTMLElement>('[data-sonner-toast]')];
const front = () => document.querySelector<HTMLElement>('[data-sonner-toast][data-front="true"]')!;
const behind = () =>
	document.querySelector<HTMLElement>('[data-sonner-toast][data-front="false"]')!;
const textSize = (size: string) => (document.documentElement.style.fontSize = size);

/** Shows the toasts at 320 x 568, the last one in front, and puts the pointer on that one. */
async function showAndHover(...texts: string[]) {
	await page.viewport(320, 568);
	render(Toaster);
	for (const text of texts) toast(text, { duration: Infinity });
	await vi.waitFor(() => {
		expect(toasts()).toHaveLength(texts.length);
		for (const el of toasts()) expect(el.dataset.mounted).toBe('true');
	});
	await userEvent.hover(front());
	await vi.waitFor(() => {
		for (const el of toasts()) expect(el.dataset.expanded).toBe('true');
	});
	for (const el of toasts()) await stopped(el);
}

afterEach(async () => {
	toast.dismiss();
	await allGone();
	await cleanup();
	textSize('');
	// The next file runs in the same browser page, so leave no pointer where a toast shows.
	await userEvent.hover(document.documentElement, { position: { x: 1, y: 1 } });
});

describe('a toast under the pointer', () => {
	it('grows with its text and keeps it inside', async () => {
		await showAndHover(LONG);
		const before = front().getBoundingClientRect().height;

		textSize('200%');

		await vi.waitFor(() => {
			const box = front().getBoundingClientRect();
			const text = front().querySelector('[data-title]')!.getBoundingClientRect();
			expect(front().dataset.expanded).toBe('true');
			expect(text.height).toBeGreaterThan(before);
			expect(text.top).toBeGreaterThanOrEqual(box.top);
			expect(text.bottom).toBeLessThanOrEqual(box.bottom);
			expect(box.height).toBeGreaterThan(before);
		});
	});

	it('leaves the toast behind it at the height Sonner measured', async () => {
		await showAndHover(LONG, 'Saved');
		const measured = behind().style.getPropertyValue('--initial-height');
		expect(parseFloat(measured)).toBeGreaterThan(0);

		textSize('200%');

		expect(behind().dataset.expanded).toBe('true');
		expect(getComputedStyle(behind()).height).toBe(measured);
	});
});
