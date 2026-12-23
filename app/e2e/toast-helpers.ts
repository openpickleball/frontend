import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

// Shared by e2e/toasts.spec.ts and e2e-pwa/toasts.spec.ts (frontend#927, frontend#930).

export async function largeText(page: Page) {
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	});
}

export const toastWith = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });

/**
 * What is wrong with where the toast and its contents are. A line of text, the icon or the button
 * is inside the shape when all four of its corners are inside the rounded border box.
 */
export function problems(toast: Locator, tabBarTop: number) {
	return toast.evaluate((el, tabBarTop) => {
		if (el.getAnimations().length > 0) return ['still moving'];
		const box = el.getBoundingClientRect();
		const radius = Math.min(
			parseFloat(getComputedStyle(el).borderTopLeftRadius),
			box.width / 2,
			box.height / 2
		);
		const inShape = (x: number, y: number) => {
			if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false;
			// The distance past the center of the nearest corner's circle, on each axis.
			const dx = Math.max(box.left + radius - x, x - (box.right - radius), 0);
			const dy = Math.max(box.top + radius - y, y - (box.bottom - radius), 0);
			return Math.hypot(dx, dy) <= radius + 0.5;
		};

		const parts: [string, DOMRect][] = [];
		const texts = document.createTreeWalker(
			el.querySelector('[data-content]')!,
			NodeFilter.SHOW_TEXT
		);
		while (texts.nextNode()) {
			const range = document.createRange();
			range.selectNodeContents(texts.currentNode);
			for (const line of range.getClientRects()) {
				if (line.width > 0) parts.push([`text "${texts.currentNode.textContent?.trim()}"`, line]);
			}
		}
		const icon = el.querySelector('[data-icon] svg');
		if (icon) parts.push(['icon', icon.getBoundingClientRect()]);
		for (const button of el.querySelectorAll('[data-button]')) {
			parts.push(['button', button.getBoundingClientRect()]);
		}

		const found: string[] = [];
		for (const [name, r] of parts) {
			const corners = [
				[r.left, r.top],
				[r.right, r.top],
				[r.left, r.bottom],
				[r.right, r.bottom]
			];
			if (!corners.every(([x, y]) => inShape(x, y))) found.push(`${name} leaves the shape`);
			if (icon && name.startsWith('text') && r.left < icon.getBoundingClientRect().right + 4) {
				found.push(`${name} touches the icon`);
			}
		}
		if (box.left < 0 || box.right > window.innerWidth || box.top < 0) {
			found.push(`off the screen: ${box.left} ${box.top} ${box.right}`);
		}
		if (box.bottom > tabBarTop) found.push('over the tab bar');
		return [...new Set(found)];
	}, tabBarTop);
}

/** The toast is whole and above the tab bar, `tabBarTop` pixels down the page. */
export async function expectWhole(toast: Locator, tabBarTop: number) {
	await expect(toast).toBeVisible();
	// A toast goes away by itself, but not while the pointer is on it.
	await toast.hover();
	await expect.poll(() => problems(toast, tabBarTop)).toEqual([]);
}

/** The height and the text size of each button in the toast. */
export const buttonSizes = (toast: Locator) =>
	toast.locator('[data-button]').evaluateAll((buttons) =>
		buttons.map((button) => ({
			height: button.getBoundingClientRect().height,
			font: parseFloat(getComputedStyle(button).fontSize)
		}))
	);
