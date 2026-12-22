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

	test('shows the matches played in OPEN, in the words of the API', async ({ page }) => {
		await page.goto(COMMUNITY);
		const matches = page.getByRole('region', { name: 'Matches in OPEN' });
		await expect(matches.getByTestId('chart-summary')).toHaveText([
			'The busiest of these 12 months was October 2026, with 120 or more matches.',
			'Saturday is the busiest day, with 130 or more matches.',
			'Most matches are doubles: 490 or more, against 90 or more in singles.'
		]);
		await expect(matches.getByText('Dec so far', { exact: true })).toBeVisible();
		await expect(matches.getByRole('button', { name: /^Demonstration/ })).toHaveCount(0);
	});

	for (const [failing, shown] of [
		['predictions', 'Matches in OPEN'],
		['community', 'How our predictions turned out']
	]) {
		test(`a failure of ${failing} leaves the other stat, and Try again brings it back`, async ({
			page
		}) => {
			// The mock worker answers in the page, so fail the read there.
			await page.addInitScript((name) => {
				const real = window.fetch;
				(window as unknown as { failStat: boolean }).failStat = true;
				window.fetch = (input, init) => {
					const url = input instanceof Request ? input.url : String(input);
					return url.includes(`/insights/${name}`) &&
						(window as unknown as { failStat: boolean }).failStat
						? Promise.resolve(new Response('{}', { status: 500 }))
						: real(input, init);
				};
			}, failing);
			await page.goto(COMMUNITY);
			await expect(
				page.getByRole('region', { name: shown }).getByTestId('chart-summary').first()
			).toBeVisible();
			await expect(page.getByTestId('chart-numbers')).toHaveCount(failing === 'community' ? 1 : 3);
			await page.evaluate(() => {
				(window as unknown as { failStat: boolean }).failStat = false;
			});
			await page.getByRole('button', { name: 'Try again' }).click();
			await expect(page.getByTestId('chart-numbers')).toHaveCount(4);
		});
	}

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
				await expect(page.getByTestId('count-row')).toHaveCount(21);
				// Every table on the page: the predictions, then the matches by month, day and format.
				const tables = page.getByTestId('chart-numbers');
				await expect(tables).toHaveCount(4);
				for (const table of await tables.all()) {
					await tabTo(page, table.locator('summary'));
					await page.keyboard.press('Enter');
					await expect(table.getByRole('table')).toBeVisible();
				}
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(over).toBe(0);
				await expectNoAxeViolations(page);
			});
		}
	}
});
