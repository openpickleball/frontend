import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	expectNavCurrent,
	expectNoAxeViolations,
	signIn,
	skipPasskeyStep,
	submitSignIn,
	tabTo
} from './helpers';

// The Community page (frontend#794). Runs against PUBLIC_API_MOCK=all, signed in as the made-up
// player Tamsin Vale.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const mine = `/players/${byKey('tamsin').code}/insights`;
const COMMUNITY = '/insights/community';

test('a signed-out visitor signs in first and comes back', async ({ page }) => {
	await page.goto(COMMUNITY);
	await expect(page).toHaveURL(/\/account\/login\?next=/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(COMMUNITY);
	await expect(page.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
});

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('is the last section of your own Insights, and the format pick comes back with you', async ({
		page
	}) => {
		await page.goto(`${mine}?format=singles`);
		const link = page.getByRole('link', { name: 'Community page' });
		await expect(link).toBeVisible();
		await expect(page.getByRole('main').getByRole('heading', { level: 2 }).last()).toHaveText(
			'Community'
		);
		await link.click();
		await expect(page).toHaveURL(`${COMMUNITY}?format=singles`);
		await expect(page).toHaveTitle('Community · OPEN Pickleball');
		await expectNavCurrent(page, 'Home');
		await page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Insights' })
			.click();
		await expect(page).toHaveURL(`${mine}?format=singles`);
	});

	test("is not on another player's Insights, nor in the preview of yours", async ({ page }) => {
		for (const path of [`/players/${byKey('oren').code}/insights`, `${mine}?preview=1`]) {
			await page.goto(path);
			await expect(page.getByRole('heading', { name: 'Rating history' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Community page' })).toHaveCount(0);
		}
	});

	test('links to How community stats work, which links back', async ({ page }) => {
		await page.goto(COMMUNITY);
		await page.getByRole('link', { name: 'How community stats work' }).click();
		await expect(page).toHaveURL('/community-stats');
		await page.getByRole('link', { name: 'Community page' }).click();
		await expect(page).toHaveURL(COMMUNITY);
	});

	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [320, 375, 1280]) {
			test(`fits ${width}px with no sideways scroll or AA violation, the table open by keyboard (${scheme})`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 800 });
				await page.emulateMedia({ colorScheme: scheme });
				await page.goto(COMMUNITY);
				await expect(page.getByTestId('prediction-group')).toHaveCount(9);
				await expect(page.getByTestId('prediction-limits').getByRole('listitem')).toHaveCount(6);
				const summary = page.getByTestId('chart-numbers').locator('summary');
				await tabTo(page, summary);
				await page.keyboard.press('Enter');
				await expect(page.getByRole('table')).toBeVisible();
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(over).toBe(0);
				await expectNoAxeViolations(page);
			});
		}
	}
});
