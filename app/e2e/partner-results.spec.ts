import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';
import { codeOf, seedPartners } from './partner-matches';

// Your results with each partner against what the ratings predicted (frontend#800), on your own
// Partners page. Runs against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale.

const partnersOf = (key: string) => `/players/${codeOf(key)}/insights/partners`;
const MINE = partnersOf('tamsin');

const section = (page: Page) => page.getByRole('region', { name: 'Partners', exact: true });
const list = (page: Page, name: string) =>
	section(page).getByRole('list', { name, exact: true }).getByRole('listitem');
const label = (page: Page) => section(page).getByRole('button', { name: /^Pilot rating/ });
const note = (page: Page) => section(page).getByText(/^This compares the points your team won/);
const showAll = (page: Page) => section(page).getByRole('button', { name: 'Show all partners' });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('puts the best results first and the rest in the order sent', async ({ page }) => {
	await seedPartners(page);
	await page.goto(MINE);
	await expect(list(page, 'Best results together')).toHaveText([
		/Idris Coldwell\s*4\.8 more points in every 100 than predicted, over 6 matches\s*Played 6/,
		/Kit Ashdown\s*3\.2 more points in every 100 than predicted, over 5 matches\s*Played 5/,
		/Oren Quill\s*1\.2 more points in every 100 than predicted, over 8 matches\s*Played 8/
	]);
	const first = [
		/Bea Marlowe\s*3\.1 fewer points in every 100 than predicted, over 7 matches\s*Played 7/,
		/Rosa Fenwick\s*0\.9 more points in every 100 than predicted, over 5 matches/,
		/Nell Brightwater\s*About as many points as predicted, over 5 matches/,
		/Maximilienne Quill\w+\s*12\.0 fewer points in every 100 than predicted, over 5 matches/,
		/Isolde Fernhollow\s*3 more matches to compare your results\s*Played 2/
	];
	await expect(list(page, 'Your other partners')).toHaveText(first);
	await expect(note(page)).toBeVisible();
	await expect(label(page)).toHaveCount(1);

	await showAll(page).focus();
	await page.keyboard.press('Enter');
	await expect(list(page, 'Your other partners')).toHaveText([
		...first,
		/Corin Ashby\s*4 more matches to compare your results\s*Played 1/,
		/Inactive player\s*Played 1\s*Won 1\s*Lost 0/
	]);
	await expect(section(page).getByRole('link', { name: /^Corin Ashby/ })).toBeFocused();
	await expect(showAll(page)).toHaveCount(0);
});

test('says how many more matches it takes, in one list with no label', async ({ page }) => {
	await page.goto(MINE);
	const rows = list(page, 'Partners of Tamsin Vale');
	await expect(rows).toHaveCount(5);
	await expect(rows.getByText(/^[345] more matches to compare your results$/)).toHaveCount(5);
	await expect(note(page)).toBeVisible();
	await expect(section(page).getByRole('heading')).toHaveCount(0);
	await expect(label(page)).toHaveCount(0);
});

for (const [who, path, name] of [
	['the preview of your own page', `${MINE}?preview=1`, 'Tamsin Vale'],
	["another player's page", partnersOf('oren'), 'Oren Quill']
]) {
	test(`shows only the records on ${who}`, async ({ page }) => {
		await seedPartners(page);
		await page.goto(path);
		await expect(list(page, `Partners of ${name}`).first()).toBeVisible();
		await expect(section(page).getByRole('heading')).toHaveCount(0);
		await expect(label(page)).toHaveCount(0);
		await expect(section(page)).not.toContainText(/predicted|to compare|together/);
	});
}

for (const colorScheme of ['light', 'dark'] as const) {
	for (const [width, large] of [
		[320, false],
		[375, false],
		[1280, false],
		[320, true]
	] as const) {
		const size = `${width}px${large ? ' at 200% text' : ''}`;
		test(`opens the label by keyboard, fits and passes axe (${colorScheme}, ${size})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await seedPartners(page);
			await page.goto(MINE);
			await expect(list(page, 'Best results together')).toHaveCount(3);
			if (large) {
				await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			}
			await showAll(page).press('Enter');
			await expect(list(page, 'Your other partners')).toHaveCount(7);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await label(page).press('Enter');
			await expect(page.getByRole('dialog', { name: /^Pilot rating/ })).toContainText(
				'Your pilot rating is calculated from your match results.'
			);
			await page.keyboard.press('Escape');
			await expect(label(page)).toBeFocused();
		});
	}
}
