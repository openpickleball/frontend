import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. `window.__openMock.holdAgreements` makes the mock backend
// answer 403 `agreements_required`, as backend ADR 0082 does after a version bump.

type Which = 'both' | 'terms' | 'privacy' | 'none';

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

async function hold(page: import('@playwright/test').Page, which: Which, fails = false) {
	await page.evaluate(
		([w, f]) => window.__openMock?.holdAgreements(w as Which, f as boolean),
		[which, fails]
	);
}

const accept = (page: import('@playwright/test').Page) =>
	page.getByRole('button', { name: 'Accept and continue' });

test('held on load: lists both changed agreements, accepts, then shows the page', async ({
	page
}) => {
	await hold(page, 'both');
	await page.goto('/matches');
	const heading = page.getByRole('heading', {
		level: 1,
		name: 'Our Terms and Privacy Policy changed'
	});
	await expect(heading).toBeFocused();
	await expect(page.getByRole('link', { name: /Terms of Service/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Privacy Policy/ })).toBeVisible();
	await accept(page).click();
	await expect(accept(page)).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
});

test('lists only the agreement that changed, and accepts with the keyboard', async ({ page }) => {
	await hold(page, 'privacy');
	await page.goto('/matches');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Our Privacy Policy changed' })
	).toBeFocused();
	await expect(page.getByRole('link', { name: /Terms of Service/ })).toHaveCount(0);
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: /Privacy Policy/ }).first()).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(accept(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(accept(page)).toHaveCount(0);
});

test('held mid-session: the next call that fails opens the agreements page', async ({ page }) => {
	await page.goto('/');
	await hold(page, 'terms');
	// The app's next first-party call gets the 403. A background read may get there first and
	// replace the nav before the click lands, so a lost click is fine.
	await page
		.getByRole('link', { name: 'Matches' })
		.first()
		.click({ timeout: 3000 })
		.catch(() => {});
	await expect(
		page.getByRole('heading', { level: 1, name: 'Our Terms of Service changed' })
	).toBeVisible();
});

test('shows the 422 field error and stays held', async ({ page }) => {
	await hold(page, 'both', true);
	await page.goto('/matches');
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText('Accept the Privacy Policy.');
	await expect(accept(page)).toBeVisible();
});

test('shows the lost-connection text, then accepts once back online', async ({ page, context }) => {
	await hold(page, 'both');
	await page.goto('/matches');
	await expect(accept(page)).toBeVisible();
	await context.setOffline(true);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(
		"We can't reach the server. Check your connection and try again."
	);
	await context.setOffline(false);
	await accept(page).click();
	await expect(accept(page)).toHaveCount(0);
});

test('keeps sign out, the data copy and Settings reachable while held', async ({ page }) => {
	await hold(page, 'both');
	await page.goto('/matches');
	await page.getByRole('link', { name: 'Copy of your data' }).click();
	await expect(page).toHaveURL(/\/profile\/data$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Copy of your data' })).toBeVisible();
	await page.goto('/settings');
	await expect(page.getByRole('button', { name: /Delete your account/ })).toBeVisible();
	await page.goto('/matches');
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
});

test('is usable at 320px with no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await hold(page, 'both');
	await page.goto('/matches');
	await expect(accept(page)).toBeVisible();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
