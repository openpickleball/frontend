import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, THISTLE_BAY } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signInWithCode } from './helpers';
import { DURING, LEAGUE, seedUpload, uploadedMatch } from './uploads';

// How Organize and an Event's page fit a phone (plan `organizer-work-first`, criteria 3, 7 and 14).
// Runs against PUBLIC_API_MOCK=all, with made-up organizers and matches.

type MockHelpers = { removeMembership: (email: string, organizer: string) => void };

/** Signs in as a member of one organizer only, which is in its trial. */
async function signInOnTrial(page: Page) {
	await page.goto('/account/login');
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		([email, organizer]) =>
			(window as unknown as { __openMock: MockHelpers }).__openMock.removeMembership(
				email,
				organizer
			),
		[MANAGER_EMAIL, THISTLE_BAY]
	);
	await signInWithCode(page, MANAGER_EMAIL, { open: false });
}

test('the first Event is on the screen as Organize opens, in a trial too', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await signInOnTrial(page);
	await page.goto('/organizer');
	await expect(page.getByText(/is in its trial: 3 of 10 matches confirmed/)).toBeVisible();
	const first = page.getByRole('list', { name: 'Your Events' }).getByRole('listitem').first();
	const name = (await first.getByRole('link').first().boundingBox())!;
	const tabBar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
	expect(name.y + name.height).toBeLessThanOrEqual(tabBar.y);
	expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('a member with no player profile gets a link to it, then the disputes', async ({ page }) => {
	await page.clock.setFixedTime(DURING);
	await signInOnTrial(page);
	await page.goto('/organizer');
	const disputes = page.getByRole('region', { name: 'Disputes to settle' });
	await expect(
		disputes.getByText('You need a player profile to see disputes and held matches here.')
	).toBeVisible();
	await expect(page.getByRole('textbox')).toHaveCount(0);
	await disputes.getByRole('link', { name: 'Finish your player profile' }).click();
	await expect(page).toHaveURL(/\/profile\/details$/);

	await page.getByLabel('Month').selectOption('6');
	await page.getByLabel('Year').fill('1990');
	await page.getByRole('radio', { name: 'Woman' }).click();
	await page.getByLabel('First name').fill('Wren');
	await page.getByLabel('Last name').fill('Mock');
	await page.getByRole('button', { name: 'Save and show my code' }).click();
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toHaveCount(0);
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Organize' })
		.click();
	await expect(disputes.getByRole('list').getByRole('link').first()).toBeVisible();
	await expect(disputes.getByText('You need a player profile')).toHaveCount(0);
});

const PAGES = [
	{ name: 'Organize', path: '/organizer' },
	{ name: 'an Event', path: LEAGUE }
];

for (const scheme of ['light', 'dark'] as const) {
	for (const { name, path } of PAGES) {
		test(`${name} fits large text and passes axe, with everything open (${scheme})`, async ({
			page
		}) => {
			await page.setViewportSize({ width: 320, height: 568 });
			await page.emulateMedia({ colorScheme: scheme });
			await page.clock.setFixedTime(DURING);
			await signInWithCode(page, MANAGER_EMAIL);
			await seedUpload(page, { matches: [{ code: uploadedMatch(1) }], failed: 1 });
			await page.goto(path);
			await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
			await expect(page.getByRole('main').locator('[aria-busy="true"]')).toHaveCount(0);
			const summaries = page.getByRole('main').locator('summary');
			expect(await summaries.count()).toBeGreaterThanOrEqual(2);
			for (const summary of await summaries.all()) {
				expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
				await summary.click();
			}
			await expectNoAxeViolations(page, { settle: 'finite' });
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
