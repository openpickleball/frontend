import type { Locator, Page } from '@playwright/test';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { emailsLoaded, signIn } from './helpers';

// The main area takes focus only while the skip link uses it (frontend#520). If it could always
// take it, a click on plain text or, in Safari, on a button would put focus there.

const main = (page: Page) => page.locator('#main');
const skipLink = (page: Page) => page.getByRole('link', { name: 'Skip to content' });
const noTabindex = (page: Page) => expect(main(page)).not.toHaveAttribute('tabindex');

/** Click `text`, press Tab, and give whether focus went on from there and not back to the top. */
async function tabGoesOnFrom(page: Page, text: Locator) {
	// At its start: the middle of a line can be a link.
	await text.click({ position: { x: 4, y: 8 } });
	await page.keyboard.press('Tab');
	return text.evaluate((element) => {
		const focused = document.activeElement;
		return (
			focused !== null &&
			focused !== document.body &&
			(element.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
		);
	});
}

/** A click as Safari makes it: a button takes no focus, so its nearest focusable parent does. */
const safariClick = (button: Locator) =>
	button.evaluate((element: HTMLElement) => {
		(document.activeElement as HTMLElement | null)?.blur();
		element.parentElement
			?.closest<HTMLElement>('[tabindex], a[href], button, input, select, textarea')
			?.focus();
		element.click();
	});

test('Tab goes on from where the player clicked', async ({ page }) => {
	await page.goto('/account/login');
	expect(await tabGoesOnFrom(page, page.getByText('New to OPEN?'))).toBe(true);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	await emailsLoaded(page);
	const privacy = page.getByRole('heading', { name: 'Privacy', exact: true });
	expect(await tabGoesOnFrom(page, privacy)).toBe(true);
	await page.goto('/profile/details');
	expect(await tabGoesOnFrom(page, page.getByText('Where you play'))).toBe(true);
});

test('a popover gives focus back to its button after a click in Safari', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const about = page.getByRole('button', { name: 'About these ratings' });
	await expect(about).toBeVisible();
	await safariClick(about);
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(about).toBeFocused();
});

test('the skip link works every time and leaves nothing behind', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	// The Simple view switch comes first, in every build since its release (frontend#764).
	const first = main(page)
		.getByRole('link')
		.or(main(page).getByRole('button'))
		.or(main(page).getByRole('switch'))
		.first();
	await expect(first).toBeVisible();
	await emailsLoaded(page);
	await noTabindex(page);
	for (let use = 0; use < 3; use++) {
		await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
		await skipLink(page).focus();
		await page.keyboard.press('Enter');
		await expect(skipLink(page)).not.toBeFocused();
		await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(150);
		await page.keyboard.press('Tab');
		await expect(first).toBeFocused();
		await noTabindex(page);
	}
	// Twice in a row, with focus still where the first one put it.
	for (let use = 0; use < 2; use++) {
		await skipLink(page).evaluate((element: HTMLElement) => element.click());
	}
	await page.waitForTimeout(300);
	await page.keyboard.press('Tab');
	await expect(first).toBeFocused();
	await noTabindex(page);
});

test('a navigation right after the skip link leaves nothing behind', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/settings');
	const details = main(page).getByRole('link', { name: /Profile details/ });
	await expect(details).toBeVisible();
	for (let use = 0; use < 2; use++) {
		await page.evaluate(() => {
			document.querySelector<HTMLElement>('a[href="#main"]')?.click();
			document.querySelector<HTMLElement>('#main a[href="/profile/details"]')?.click();
		});
		await expect(page).toHaveURL(/\/profile\/details$/);
		await page.waitForTimeout(300);
		await noTabindex(page);
		await page.goBack();
		await expect(details).toBeVisible();
		await noTabindex(page);
	}
});
