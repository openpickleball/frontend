import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The help rows are mailto links. These tests check where they point and how the keyboard
// reaches them, and never click one, so no mail app opens.
const HELP = [
	['Help for players', 'mailto:info@openpb.org?subject=Player%20help'],
	['Help for organizers', 'mailto:info@openpb.org?subject=Organizer%20help'],
	['Help for partners', 'mailto:info@openpb.org?subject=Partner%20help']
] as const;

test.describe('Help links in Settings', () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/profile');
		await expect(page.getByRole('heading', { level: 2, name: 'Help and about' })).toBeVisible();
	});

	test('fit a 320px screen and each writes an email in the same tab', async ({ page }) => {
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBeLessThanOrEqual(0);
		for (const [name, href] of HELP) {
			const link = page.getByRole('link', { name });
			await link.scrollIntoViewIfNeeded();
			await expect(link).toBeInViewport({ ratio: 1 });
			await expect(link).toHaveAttribute('href', href);
			await expect(link).not.toHaveAttribute('target');
		}
	});

	test('Tab reaches each help link in order after Send feedback', async ({ page }) => {
		await page.getByRole('button', { name: 'Send feedback' }).focus();
		for (const [name] of HELP) {
			await page.keyboard.press('Tab');
			const link = page.getByRole('link', { name });
			await expect(link).toBeFocused();
			// The Item row's focus ring: a 2px solid outline.
			await expect(link).toHaveCSS('outline-style', 'solid');
			await expect(link).toHaveCSS('outline-width', '2px');
		}
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: /Terms of Service/ })).toBeFocused();
	});

	test('the page has no WCAG 2.1 AA violations', async ({ page }) => {
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
});
