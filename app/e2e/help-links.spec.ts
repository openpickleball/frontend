import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { emailsLeftOut, emailsLoaded, signIn } from './helpers';

// The help rows are mailto links. These tests check where they point and how the keyboard
// reaches them, and never click one, so no mail app opens.
const PLAYERS = ['Help for players', 'mailto:info@openpb.org?subject=Player%20help'] as const;
const ORGANIZERS = [
	'Help for organizers',
	'mailto:info@openpb.org?subject=Organizer%20help'
] as const;
const PARTNERS = ['Help for partners', 'mailto:info@openpb.org?subject=Partner%20help'] as const;

/** Sign in on a 320px screen and open Settings. */
async function openSettings(page: Page, email: string) {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, email, MOCK_PASSWORD);
	await page.goto('/settings');
	await expect(page.getByRole('heading', { level: 2, name: 'Help and about' })).toBeVisible();
}

/** The page fits the screen, and each help link is fully visible and writes an email here. */
async function expectHelpLinks(page: Page, links: readonly (readonly [string, string])[]) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
	for (const [name, href] of links) {
		const link = page.getByRole('link', { name });
		await link.scrollIntoViewIfNeeded();
		await expect(link).toBeInViewport({ ratio: 1 });
		await expect(link).toHaveAttribute('href', href);
		await expect(link).not.toHaveAttribute('target');
	}
}

/**
 * From Send feedback, Tab reaches Become an organizer and Create a club, then each help link, with a
 * focus ring, then the terms.
 */
async function expectTabOrder(page: Page, links: readonly (readonly [string, string])[]) {
	await page.getByRole('button', { name: 'Send feedback' }).focus();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: /^Become an organizer/ })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: /^Create a club/ })).toBeFocused();
	for (const [name] of links) {
		await page.keyboard.press('Tab');
		const link = page.getByRole('link', { name });
		await expect(link).toBeFocused();
		// The Item row's focus ring: a 2px solid outline.
		await expect(link).toHaveCSS('outline-style', 'solid');
		await expect(link).toHaveCSS('outline-width', '2px');
	}
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: /Terms of Service/ })).toBeFocused();
}

test.describe('Help links in Settings for a player', () => {
	test.beforeEach(async ({ page }) => {
		await openSettings(page, VERIFIED_EMAIL);
		await emailsLoaded(page);
	});

	test('fit a 320px screen and each writes an email in the same tab', async ({ page }) => {
		await expectHelpLinks(page, [PLAYERS, PARTNERS]);
	});

	test('has no organizer help, and no organizer wording but in the two rows to start one and who records a match', async ({
		page
	}) => {
		await expect(page.getByRole('link', { name: ORGANIZERS[0] })).toHaveCount(0);
		await expect(page.getByRole('link', { name: /^Become an organizer/ })).toBeVisible();
		const rest = await page.locator('main').evaluate((main) => {
			const copy = main.cloneNode(true) as HTMLElement;
			copy.querySelector('a[href="/organizer/new"]')?.remove();
			copy.querySelector('a[href="/clubs/new"]')?.remove();
			copy.querySelector('#recorded_match_emails-description')?.remove();
			return copy.textContent ?? '';
		});
		expect(rest).not.toMatch(/organizer/i);
	});

	test('Tab reaches Become an organizer, then each help link in order', async ({ page }) => {
		await expectTabOrder(page, [PLAYERS, PARTNERS]);
	});

	test('the page has no WCAG 2.1 AA violations', async ({ page }) => {
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
});

test.describe('Help links in Settings for an organizer member', () => {
	test.beforeEach(async ({ page }) => {
		await openSettings(page, ORGANIZER_EMAIL);
		await emailsLeftOut(page);
		// The memberships load after sign-in. The prompt shows once they have.
		await expect(page.getByText('Organizer actions need two-factor authentication.')).toBeVisible();
	});

	test('adds organizer help between players and partners', async ({ page }) => {
		await expectHelpLinks(page, [PLAYERS, ORGANIZERS, PARTNERS]);
		await expectTabOrder(page, [PLAYERS, ORGANIZERS, PARTNERS]);
	});

	test('the page has no WCAG 2.1 AA violations', async ({ page }) => {
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
});
