import { buildCode } from '../src/lib/domain/codes';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// The Rating history page (frontend#408), reached from the "Every change" link on Home's Rating
// history section. Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com).
// Her made-up changes: Doubles has four live updates and a recount, Mixed doubles two live updates
// and a recount, Singles a removal and two live updates.

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

const rows = (page: import('@playwright/test').Page) =>
	page.getByTestId('rating-history').getByRole('listitem');

test('Home links to every change, keeping the picked format, and back goes to Home', async ({
	page
}) => {
	const section = page.getByTestId('player-rating-history');
	await expect(section.getByRole('link', { name: 'Every change' })).toHaveAttribute(
		'href',
		'/ratings/history'
	);
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	await expect(section.getByRole('link', { name: 'Every change' })).toHaveAttribute(
		'href',
		'/ratings/history?format=singles'
	);
	await section.getByRole('link', { name: 'Every change' }).click();
	await expect(page).toHaveURL(/\/ratings\/history\?format=singles$/);
	await expect(page.getByTestId('history-format')).toHaveText('Singles');

	const back = page.locator('#main').getByRole('link', { name: 'Home', exact: true });
	await expect(back).toHaveAttribute('href', '/?format=singles');
	await back.click();
	await expect(page).toHaveURL(/\/(\?format=singles)?$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
});

test('the public profile has no Every change link', async ({ page }) => {
	await page.getByRole('link', { name: 'See your public profile' }).click();
	await expect(page.getByTestId('player-rating-history')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Every change' })).toHaveCount(0);
});

test('lists only the picked format on Rating history, newest first', async ({ page }) => {
	await page.goto('/ratings/history?format=mixed_doubles');
	const list = page.getByTestId('rating-history');
	// Her mixed doubles changes: a live update, a recount, a live update.
	await expect(rows(page)).toHaveCount(3);
	// The newest came from her mixed doubles match with Oren on 15 Oct, confirmed later.
	const first = rows(page).first();
	const match = buildCode('match', 'ZZZ00000004');
	await expect(first.getByRole('link')).toHaveAttribute('href', `/matches/${match}`);
	await expect(first).toContainText('Played 15 Oct 2026');
	await expect(first).toContainText('+0.04');
	await expect(first).toContainText('3.42');
	await expect(first).toContainText('Reliability: 65 out of 100');
	await expect(first).toContainText('Demonstration');
	// A recount reads in plain words: the date, not the format, under its title, then its icon.
	const recount = rows(page).nth(1);
	await expect(recount.getByTestId('history-plain-row')).toBeVisible();
	await expect(recount).toContainText(/^\s*Recounted\s*Demonstration\s*16 Nov 2026/);
	await expect(recount).not.toContainText('Mixed doubles');
	await expect(recount.getByTestId('row-icon')).toHaveAttribute('data-kind', 'replay');
	await expect(rows(page).nth(2)).toContainText('Played');
	await expect(list.getByRole('button', { name: 'Older' })).toHaveCount(0);
	await expect(page.getByTestId('history-format')).toHaveText('Mixed doubles');

	// Singles: the rating a recount took away, then two live updates.
	await page.goto('/ratings/history?format=singles');
	await expect(page.getByTestId('history-format')).toHaveText('Singles');
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page).first()).toContainText(/^\s*Removed\s*Demonstration\s*16 Nov 2026/);
	await expect(rows(page).first()).toContainText('this rating no longer applies');
	await expect(rows(page).first().getByTestId('row-icon')).toHaveAttribute('data-kind', 'removed');
	// With no format it opens on Doubles: four live updates and a recount.
	await page.goto('/ratings/history');
	await expect(page.getByTestId('history-format')).toHaveText('Doubles');
	await expect(rows(page)).toHaveCount(5);
	await expect(rows(page).nth(1)).toContainText(/^\s*Recounted/);
	await expect(page.getByRole('main')).not.toContainText(/OPEN rating|replay|engine/i);
});

test('a match opened from Rating history links back to Rating history', async ({ page }) => {
	await page.goto('/ratings/history?format=mixed_doubles');
	await page.getByTestId('rating-history').getByRole('link').first().click();
	await expect(page).toHaveURL(/\/matches\/M-/);
	const back = page.locator('#main').getByRole('link', { name: 'Rating history', exact: true });
	await expect(back).toHaveAttribute('href', '/ratings/history?format=mixed_doubles');
	await back.click();
	await expect(page).toHaveURL(/\/ratings\/history\?format=mixed_doubles$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Rating history' })).toBeVisible();
	await expect(page.getByTestId('history-format')).toHaveText('Mixed doubles');
	// A plain click goes back in history, so there is no extra entry.
	await page.goBack();
	await expect(page).not.toHaveURL(/\/matches\/M-/);
});

test('takes Rating history by keyboard, each match row one link to its match', async ({ page }) => {
	await page.goto('/ratings/history?format=mixed_doubles');
	const links = page.getByTestId('rating-history').getByRole('link');
	// Two of the three came from one match each. The recount is not a link.
	await expect(links).toHaveCount(2);
	await expect(links.first()).toHaveAccessibleName(
		/^Mixed doubles, played 15 Oct 2026, .+\. Change \+0\.04, rating after 3\.42, reliability 65 out of 100\. Demonstration\.$/
	);
	await links.first().focus();
	await page.keyboard.press('Tab');
	await expect(links.nth(1)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-/);
});

test('fits Rating history at 320px with no sideways scroll', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/ratings/history?format=doubles_women');
	await expect(rows(page)).toHaveCount(2);
	const scroll = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(scroll).toBe(0);
});
