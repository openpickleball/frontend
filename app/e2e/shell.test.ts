import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

const TABS = [
	{ name: 'Home', path: '/' },
	{ name: 'Players', path: '/players' }
];

/** Each tab's and Menu's size, how many lines its label takes, and whether it overflows. */
function measureTabs(tabBar: Locator) {
	return tabBar.locator(':scope > a, :scope > button').evaluateAll((items) =>
		items.map((link) => {
			const box = link.getBoundingClientRect();
			// The label is the link's text, or its aria-hidden span when the name says more.
			const label = [...link.childNodes].find(
				(node) =>
					(node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) ||
					(node instanceof HTMLElement && node.matches('span[aria-hidden="true"]'))
			);
			const range = document.createRange();
			if (label) range.selectNodeContents(label);
			return {
				label: link.textContent?.trim(),
				width: box.width,
				height: box.height,
				// One client rect per line the label takes.
				lines: range.getClientRects().length,
				overflow: link.scrollWidth > link.clientWidth
			};
		})
	);
}

// The signed-in pages send a signed-out visitor to sign in, so sign in to the mock backend first.
function signInAsPlayer(page: Page) {
	return signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
}

test('the home page loads with the app title', async ({ page }) => {
	await signInAsPlayer(page);
	await expect(page).toHaveTitle(/OPEN Pickleball/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the tab bar navigates to each tab and aria-current follows', async ({ page }) => {
	await signInAsPlayer(page);
	const tabBar = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });

	for (const { name, path } of TABS) {
		const link = tabBar.getByRole('link', { name, exact: true });
		await link.click();
		await expect(page).toHaveURL(path);
		await expect(tabBar.locator('[aria-current="page"]')).toHaveCount(1);
		await expect(link).toHaveAttribute('aria-current', 'page');
	}
});

test('the account pages have no tab bar', async ({ page }) => {
	await page.goto('/account/login');
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
});

test('an unknown route shows a not-found page with a way home', async ({ page }) => {
	await signInAsPlayer(page);
	await page.goto('/does-not-exist');
	await expect(
		page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
	).toBeVisible();
	await expect(page).toHaveTitle(/^We couldn't find this page/);
	await page.locator('#main').getByRole('link', { name: 'Back to home' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
});

for (const width of [320, 375]) {
	test(`the three tabs fit a ${width}px phone: one line each, 44px targets, the count on the bell`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 740 });
		await signInAsPlayer(page);
		const tabBar = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
		// Home has no badge: the count is on the bell in the top bar.
		await expect(tabBar.getByTestId('needs-you-badge')).toHaveCount(0);
		await expect(tabBar.getByRole('link')).toHaveCount(2);
		await expect(tabBar.getByRole('button', { name: 'Menu' })).toHaveCount(1);
		const tabs = await measureTabs(tabBar);
		expect(tabs).toHaveLength(3);
		for (const tab of tabs) {
			expect(tab.width).toBeGreaterThanOrEqual(44);
			expect(tab.height).toBeGreaterThanOrEqual(44);
			expect(tab.lines).toBe(1);
			expect(tab.overflow).toBe(false);
		}
		const bell = page.getByRole('banner').getByTestId('notifications-bell');
		await expect(bell.getByTestId('needs-you-badge')).toBeVisible();
		expect((await bell.boundingBox())?.width).toBeGreaterThanOrEqual(44);
		// The badge stays inside the bell's 44px box.
		const inside = await bell.evaluate((link) => {
			const badge = link.querySelector('[data-testid="needs-you-badge"]')!.getBoundingClientRect();
			const box = link.getBoundingClientRect();
			return (
				badge.left >= box.left &&
				badge.right <= box.right &&
				badge.top >= box.top &&
				badge.bottom <= box.bottom
			);
		});
		expect(inside).toBe(true);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width
		);
	});
}

test("an organizer member's tab bar fits a 320px phone with each item current in turn", async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 740 });
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	const tabBar = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
	const menu = tabBar.getByRole('button', { name: 'Menu' });
	await expect(tabBar.getByRole('link')).toHaveCount(2);
	await expect(tabBar.getByRole('link', { name: 'Events' })).toHaveCount(0);

	async function fits(path: string) {
		for (const tab of await measureTabs(tabBar)) {
			expect(tab.width, `${tab.label} on ${path}`).toBeGreaterThanOrEqual(44);
			expect(tab.height, `${tab.label} on ${path}`).toBeGreaterThanOrEqual(44);
			expect(tab.lines, `${tab.label} on ${path}`).toBe(1);
			expect(tab.overflow, `${tab.label} on ${path}`).toBe(false);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	}

	for (const { name, path } of TABS) {
		const link = tabBar.getByRole('link', { name, exact: true });
		await link.click();
		await expect(page).toHaveURL(path);
		await expect(link).toHaveAttribute('aria-current', 'page');
		// The current tab is semibold, the widest it gets.
		await expect(link).toHaveCSS('font-weight', '600');
		await expect(menu).not.toHaveAttribute('data-current');
		await fits(path);
	}
	// A page in the menu: Menu is drawn current, semibold like a tab.
	for (const [name, path] of [
		['Record a match', '/record'],
		['Rankings', '/rankings'],
		['Events', '/organizer'],
		['Settings', '/settings']
	] as const) {
		await openFromNav(page, name);
		await expect(page).toHaveURL(path);
		await expect(menu).toHaveAttribute('data-current', 'true');
		await expect(menu).toHaveCSS('font-weight', '600');
		await expect(tabBar.locator('[aria-current="page"]')).toHaveCount(0);
		await fits(path);
	}
});

test('the top bar has no Profile link, and the old Profile address opens Home', async ({
	page
}) => {
	await signInAsPlayer(page);
	await expect(page.getByRole('banner').getByRole('link', { name: 'Profile' })).toHaveCount(0);
	await page.goto('/profile');
	await expect(page).toHaveURL(/\/$/);
});

test('the account pages have no Profile link in the top bar', async ({ page }) => {
	await page.goto('/account/login');
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(page.getByRole('banner').getByRole('link', { name: 'Profile' })).toHaveCount(0);
});

test('the top bar has the wordmark and a 44px theme toggle, and no Sign out', async ({ page }) => {
	await signInAsPlayer(page);
	const bar = page.getByRole('banner');
	const toggle = bar.getByRole('button', { name: /^Switch to/ });
	await expect(toggle).toBeVisible();
	await expect(bar.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
	const box = await toggle.boundingBox();
	expect(box?.width).toBeGreaterThanOrEqual(44);
	expect(box?.height).toBeGreaterThanOrEqual(44);
});

test('the top bar has the bell and a 44px theme toggle, and no Sign out', async ({ page }) => {
	await signInAsPlayer(page);
	const bar = page.getByRole('banner');
	const toggle = bar.getByRole('button', { name: /^Switch to/ });
	await expect(toggle).toBeVisible();
	await expect(toggle).toHaveAttribute('title', /^Switch to/);
	await expect(bar.getByTestId('notifications-bell')).toBeVisible();
	await expect(bar.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
	const box = await toggle.boundingBox();
	expect(box?.width).toBeGreaterThanOrEqual(44);
	expect(box?.height).toBeGreaterThanOrEqual(44);
});

test('from 1024px the side bar is the banner: the bell on the logo row, Sign out and two icon buttons in the foot', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signInAsPlayer(page);
	await page.goto('/settings');
	const bar = page.getByRole('banner');
	await expect(bar).toHaveCount(1);
	expect((await bar.boundingBox())?.width).toBe(256);
	const nav = bar.getByRole('navigation', { name: 'Main' });
	await expect(nav).toBeVisible();
	await expect(nav.getByRole('link')).toHaveText([
		'Home',
		'Record a match',
		'Players',
		'Rankings',
		'Settings'
	]);
	await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
	await expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
	// The Send feedback row is gone: feedback is an icon button.
	await expect(nav.getByText('Send feedback')).toHaveCount(0);

	const bell = bar.getByTestId('notifications-bell');
	const feedback = bar.getByRole('button', { name: 'Send feedback' });
	const theme = bar.getByRole('button', { name: /^Switch to/ });
	const signOut = bar.getByRole('button', { name: 'Sign out' });
	await expect(bell).toBeVisible();
	await expect(feedback).toHaveAttribute('title', 'Send feedback');
	await expect(theme).toHaveAttribute('title', /^Switch to/);
	const [bellBox, feedbackBox, themeBox, signOutBox] = await Promise.all(
		[bell, feedback, theme, signOut].map((item) => item.boundingBox())
	);
	// Sign out is on the left, then feedback, then theme.
	expect(signOutBox!.x + signOutBox!.width).toBeLessThanOrEqual(feedbackBox!.x);
	expect(feedbackBox!.x + feedbackBox!.width).toBeLessThanOrEqual(themeBox!.x + 0.5);
	// The same size, and the right edge of the theme button lines up with the bell.
	expect(feedbackBox!.width).toBe(themeBox!.width);
	expect(feedbackBox!.height).toBe(themeBox!.height);
	expect(themeBox!.width).toBeGreaterThanOrEqual(44);
	expect(themeBox!.x + themeBox!.width).toBeCloseTo(bellBox!.x + bellBox!.width, 0);
	// The same icon size, colour and hover.
	const style = (button: typeof feedback) =>
		button.evaluate((el) => {
			const svg = [...el.querySelectorAll('svg')]
				.map((i) => i.getBoundingClientRect())
				.find((r) => r.width > 0)!;
			return { icon: svg.width, color: getComputedStyle(el).color };
		});
	expect(await style(feedback)).toEqual(await style(theme));
	// The bell is at the top, on the logo row.
	expect(bellBox!.y).toBeLessThan(80);
	// There is one Sign out on screen.
	await expect(
		page.getByRole('button', { name: 'Sign out' }).filter({ visible: true })
	).toHaveCount(1);
});

test('the feedback icon button opens the feedback form', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signInAsPlayer(page);
	await page.getByRole('banner').getByRole('button', { name: 'Send feedback' }).click();
	await expect(page.getByRole('dialog', { name: 'Send feedback' })).toBeVisible();
});
