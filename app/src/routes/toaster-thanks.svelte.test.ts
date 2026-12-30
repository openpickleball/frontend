/** The toasts with the thanks (frontend#912): read politely, and whole on a small phone with large text. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import './layout.css';
import { contributionToast, withThanks } from '#lib/features/record-match/index.js';
import { Toaster } from '#lib/ui/sonner/index.js';
import { allGone, stopped } from '#lib/ui/sonner/testing.js';

const shown = () => document.querySelector<HTMLElement>('[data-sonner-toast]');

afterEach(async () => {
	toast.dismiss();
	await allGone();
	await cleanup();
	document.documentElement.style.fontSize = '';
});

/** The parts of the toast with a corner outside its rounded shape, or outside the screen. */
function outside(el: HTMLElement): string[] {
	if (el.getAnimations().length > 0) return ['still moving'];
	const box = el.getBoundingClientRect();
	const radius = Math.min(
		parseFloat(getComputedStyle(el).borderTopLeftRadius),
		box.width / 2,
		box.height / 2
	);
	const inShape = (x: number, y: number) => {
		const dx = Math.max(box.left + radius - x, x - (box.right - radius), 0);
		const dy = Math.max(box.top + radius - y, y - (box.bottom - radius), 0);
		return Math.hypot(dx, dy) <= radius + 0.5;
	};
	const parts: [string, DOMRect][] = [];
	for (const text of el.querySelectorAll('[data-title], [data-description]')) {
		const words = document.createRange();
		words.selectNodeContents(text);
		for (const line of words.getClientRects()) parts.push(['text', line]);
	}
	const button = el.querySelector('[data-button]');
	if (button) parts.push(['button', button.getBoundingClientRect()]);
	const found = parts
		.filter(([, r]) => ![r.left, r.right].every((x) => inShape(x, r.top) && inShape(x, r.bottom)))
		.map(([name]) => `${name} leaves the shape`);
	if (box.left < 0 || box.top < 0) found.push('off the screen');
	if (box.right > window.innerWidth || box.bottom > window.innerHeight)
		found.push('off the screen');
	return found;
}

describe('a toast with the thanks', () => {
	it.each([
		['Match submitted', false],
		['Your match was sent', true],
		['12 matches were sent', true]
	])('"%s" is announced politely and fits at 320 x 568 with 200%% text', async (text, view) => {
		await page.viewport(320, 568);
		document.documentElement.style.fontSize = '200%';
		render(Toaster);
		toast(withThanks(text), {
			duration: Infinity,
			action: view ? { label: 'View', onClick: () => {} } : undefined
		});
		await vi.waitFor(() => expect(shown()?.getAttribute('data-mounted')).toBe('true'));
		const el = shown()!;
		expect(el.querySelector('[data-title]')?.textContent?.trim()).toBe(
			`${text}. Thanks for helping build OPEN.`
		);
		expect(el.querySelectorAll('[data-button]')).toHaveLength(view ? 1 : 0);
		expect(el.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		await stopped(el);
		await vi.waitFor(() => expect(outside(el)).toEqual([]));
	});

	it('fits at 320 x 568 with 200% text with the longest line about matches contributed', async () => {
		await page.viewport(320, 568);
		document.documentElement.style.fontSize = '200%';
		render(Toaster);
		const line =
			"Not counting this one, you've played in 1,234 of the 1,234,560+ matches improving OPEN.";
		// The options the record page gives its toast (frontend#913), kept on the screen.
		toast(withThanks('Match submitted'), { ...contributionToast(line), duration: Infinity });
		await vi.waitFor(() => expect(shown()?.getAttribute('data-mounted')).toBe('true'));
		const el = shown()!;
		const description = el.querySelector('[data-description]')!;
		expect(description.textContent?.trim()).toBe(line);
		expect(el.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		// The toast's own color, not Sonner's gray.
		expect(getComputedStyle(description).color).toBe(getComputedStyle(el).color);
		await document.fonts.ready;
		await stopped(el);
		await vi.waitFor(() => expect(outside(el)).toEqual([]));
	});
});
