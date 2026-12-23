import type { Locator, Page } from '@playwright/test';
import { MFA_REQUIRED_EMAIL, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { mainNav, signIn } from './helpers';

// Long toasts (frontend#927): the whole message, its icon and its button stay inside the toast's
// rounded shape, on the screen and above the tab bar. Runs against PUBLIC_API_MOCK=all.

async function largeText(page: Page) {
	await page.addInitScript(() => {
		const set = () => {
			if (document.documentElement) document.documentElement.style.fontSize = '200%';
		};
		set();
		document.addEventListener('DOMContentLoaded', set);
	});
}

const toastWith = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });

/**
 * What is wrong with where the toast and its contents are. A line of text, the icon or the button
 * is inside the shape when all four of its corners are inside the rounded border box.
 */
function problems(toast: Locator, tabBarTop: number) {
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

async function expectWhole(page: Page, toast: Locator) {
	await expect(toast).toBeVisible();
	// A toast goes away by itself, but not while the pointer is on it.
	await toast.hover();
	const tabBar = (await mainNav(page).boundingBox())!;
	await expect.poll(() => problems(toast, tabBar.y)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
	for (const [width, height] of [
		[320, 568],
		[390, 844]
	]) {
		const where = `${scheme}, ${width}px, 200% text`;

		test(`a title with a description stays inside its toast: ${where}`, async ({
			page,
			context
		}) => {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			// Share profile's dialog fails to load, so its error toast shows.
			await context.route('**/_app/immutable/**/*.js', async (route) => {
				const response = await route.fetch();
				const body = await response.text();
				if (body.includes('Share your profile')) return route.abort();
				return route.fulfill({ response, body });
			});
			await largeText(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.getByRole('button', { name: 'Share profile', exact: true }).click();
			await expectWhole(page, toastWith(page, "Share profile didn't load."));
		});

		test(`a toast with a button stays inside its shape: ${where}`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			await largeText(page);
			await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
			await expectWhole(page, toastWith(page, 'This needs two-factor authentication.'));
		});
	}
}

test('a one-line toast at the default text size is a pill', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.getByRole('button', { name: /copy/i }).first().click();
	const toast = toastWith(page, 'Code copied');
	await expectWhole(page, toast);
	const { radius, height } = await toast.evaluate((el) => ({
		radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
		height: el.getBoundingClientRect().height
	}));
	expect(radius).toBeGreaterThanOrEqual(height / 2);
});
