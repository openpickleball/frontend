import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Every route. Dynamic segments get made-up values.
const ROUTES = [
	'/',
	'/record',
	'/matches',
	'/matches/M-7QK2-H9WD-3NFA',
	'/ratings',
	'/profile',
	'/profile/security',
	'/profile/two-factor',
	'/profile/privacy',
	'/profile/data',
	'/account/sessions',
	'/does-not-exist',
	'/account/login',
	'/account/signup',
	'/account/verify-email/example-key',
	'/account/password/reset',
	'/account/password/reset/key/example-key'
];

// The signed-in routes send a signed-out visitor to sign in, so sign in to the mock backend first.
const SIGNED_IN_ROUTES = new Set([
	'/',
	'/record',
	'/matches',
	'/matches/M-7QK2-H9WD-3NFA',
	'/ratings',
	'/profile',
	'/profile/security',
	'/profile/two-factor',
	'/profile/privacy',
	'/profile/data',
	'/account/sessions',
	'/does-not-exist'
]);

function signInAsPlayer(page: Page) {
	return signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
}

// The organizer's correction page, for the mock manager (two-factor on), on the made-up Event
// match. It needs no player, so the details form never stands in the way.
const SETTLE_ROUTE = '/matches/M-W6RT-3MXC-8KHV/settle';

for (const scheme of ['dark', 'light'] as const) {
	test(`${SETTLE_ROUTE} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/account/login');
		await submitSignIn(page, MANAGER_EMAIL, MOCK_PASSWORD);
		await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page).toHaveURL(/\/$/);
		await page.goto(SETTLE_ROUTE);
		await expect(page.getByRole('heading', { name: 'First team' })).toBeVisible();

		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	for (const route of ROUTES) {
		test(`${route} has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			if (SIGNED_IN_ROUTES.has(route)) await signInAsPlayer(page);
			await page.goto(route);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
}
