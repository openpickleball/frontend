import type { Page } from '@playwright/test';
import { LINK_HANDLES, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// "Skip to content" on the link pages (frontend#520). It must not leave a second history entry, or
// the request stays behind the one that an answer or a sign out replaces. Made-up values only.

const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D';
const LOGIN = `/account/login?next=${encodeURIComponent(AUTHORIZE)}`;
const consent = (handle: string) => `/link/consent?request=${handle}`;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const focusIsIn = (page: Page, selector: string) =>
	page.evaluate((s) => document.activeElement?.closest(s) !== null, selector);

/** Use the skip link by keyboard, then check that Tab goes on inside the page's content. */
async function skip(page: Page, next: string) {
	const link = page.getByRole('link', { name: 'Skip to content' });
	await link.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#main$/);
	await expect(link).not.toBeFocused();
	await page.keyboard.press('Tab');
	await expect(button(page, next)).toBeFocused();
}

async function standIns(page: Page) {
	await page
		.context()
		.route(/^https:\/\/[a-z-]+\.example\/|\/oauth\/authorize\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>Platform</title><h1>Platform</h1>' })
		);
}

/** Go back, then load that page again, and see that no link request is in either address. */
async function backHasNo(page: Page, secret: string) {
	await page.goBack();
	expect(page.url()).not.toContain(secret);
	await page.reload();
	await page.waitForLoadState();
	expect(page.url()).not.toContain(secret);
}

for (const answer of ['Allow', "Don't allow"]) {
	test(`the request is not in the history after the skip link and ${answer}`, async ({ page }) => {
		await standIns(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(consent(LINK_HANDLES.platform));
		await expect(button(page, 'Allow')).toBeVisible();
		await skip(page, 'Sign out');
		await button(page, answer).click();
		await expect(page.getByRole('heading', { name: 'Platform' })).toBeVisible();
		await backHasNo(page, LINK_HANDLES.platform);
	});
}

test('the request is not in the history after the skip link and Sign out', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.platform));
	await expect(button(page, 'Allow')).toBeVisible();
	await skip(page, 'Sign out');
	await button(page, 'Sign out').click();
	await expect(page.getByText("You're signed out.", { exact: true })).toBeVisible();
	await expect(page).toHaveURL('/link/consent');
	await backHasNo(page, LINK_HANDLES.platform);
});

for (const way of ['Continue', 'Sign out']) {
	test(`the authorize address is not in the history after the skip link and ${way}`, async ({
		page
	}) => {
		await standIns(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(LOGIN);
		await expect(button(page, 'Continue')).toBeVisible();
		await skip(page, 'Sign out');
		await button(page, way).click();
		await expect(
			page.getByRole('heading', { name: way === 'Continue' ? 'Platform' : 'Sign in' })
		).toBeVisible();
		await backHasNo(page, 'authorize');
	});
}

test('the skip link moves focus and scrolls each time, and adds nothing to the history', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 400 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.longNames));
	await expect(button(page, 'Allow')).toBeVisible();
	const entries = await page.evaluate(() => history.length);
	for (let use = 0; use < 2; use++) {
		await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
		expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
		const link = page.getByRole('link', { name: 'Skip to content' });
		await link.focus();
		await page.keyboard.press('Enter');
		await expect(link).not.toBeFocused();
		await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(100);
		await page.keyboard.press('Tab');
		await expect(button(page, 'Sign out')).toBeFocused();
		expect(await focusIsIn(page, '#main')).toBe(true);
		// The request is still there to answer.
		await expect(button(page, 'Allow')).toBeVisible();
	}
	expect(await page.evaluate(() => history.length)).toBe(entries);
});
