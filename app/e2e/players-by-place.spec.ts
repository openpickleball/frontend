import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLACE_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

// The search by place on Players (frontend#1000). Runs against PUBLIC_API_MOCK=all, signed in as
// the made-up player Tamsin Vale, of the made-up city Zorvale. Larkenfell has more players than a
// page holds.

const EDDLEWICK = 'Eddlewick, Larkenfell, Australia';
const inEddlewick = PLACE_PLAYERS.filter((p) => p.city === 'Eddlewick').length;

const city = (page: Page) => page.getByRole('combobox', { name: 'City' });
const lookIn = (page: Page) => page.getByRole('combobox', { name: 'Look in' });
const name = (page: Page) => page.getByRole('searchbox', { name: 'Name (optional)' });
const search = (page: Page) => page.getByRole('button', { name: 'Search', exact: true });
const more = (page: Page) => page.getByRole('button', { name: 'Show more' });
const rows = (page: Page) => page.getByTestId('place-results').getByRole('listitem');
const status = (page: Page) => page.getByRole('search').getByRole('status').last();

/** Every search the page sends from now on, by its query. */
function searches(page: Page) {
	const sent: Record<string, string>[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname.endsWith('/players/search')) sent.push(Object.fromEntries(url.searchParams));
	});
	return sent;
}

async function open(page: Page) {
	await page.goto('/players?by=place');
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
}

async function pickEddlewick(page: Page) {
	await city(page).fill('edd');
	await page.getByRole('option', { name: EDDLEWICK }).click();
	await expect(city(page)).toHaveValue(EDDLEWICK);
}

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('finds the players of a city, then of the whole region, only on Search', async ({ page }) => {
	const sent = searches(page);
	await openFromNav(page, 'Players');
	await page.getByRole('radio', { name: 'Place' }).click();
	await expect(page).toHaveURL('/players?by=place');
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
	await expect(page.getByRole('heading', { name: /rankings/ })).toHaveCount(0);

	await search(page).click();
	await expect(status(page)).toHaveText('2 players found');
	await expect(
		page.getByRole('heading', { level: 2, name: 'Players in Zorvale, Quenmarch' })
	).toBeVisible();
	await expect(rows(page).filter({ hasText: 'Tamsin Vale' })).toContainText('You');

	await pickEddlewick(page);
	await lookIn(page).selectOption('All of Larkenfell');
	// The results stay the last search's until the next press.
	await expect(status(page)).toHaveText('2 players found');
	expect(sent).toEqual([{ region: 'Quenmarch', city: 'Zorvale', limit: '20' }]);

	await search(page).click();
	await expect(status(page)).toHaveText('First 20 players');
	await expect(page.getByRole('heading', { name: 'Players in Larkenfell' })).toBeVisible();
	expect(sent.at(-1)).toEqual({ region: 'Larkenfell', limit: '20' });
	await expect(page).toHaveURL('/players?by=place');
});

test('carries the name both ways, and says when nobody is found', async ({ page }) => {
	await page.goto('/players?format=singles');
	await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill('qui');
	await expect(page).toHaveURL('/players?format=singles&q=qui');
	await page.getByRole('radio', { name: 'Place' }).click();
	await expect(page).toHaveURL('/players?by=place');
	await expect(name(page)).toHaveValue('qui');
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
	await search(page).click();
	await expect(rows(page)).toHaveCount(1);
	await expect(
		page.getByRole('heading', { name: 'Players in Zorvale, Quenmarch · qui' })
	).toBeVisible();

	await name(page).fill('zzqx');
	await search(page).click();
	await expect(status(page)).toHaveText(
		'No players found for that name in Zorvale, Quenmarch. Check the spelling, or leave the name empty.'
	);
	await expect(page.getByRole('button', { name: /invite/i })).toHaveCount(0);
	await page.getByRole('radio', { name: 'Name or OPEN Code' }).click();
	await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toHaveValue('zzqx');
	await expect(page).toHaveURL('/players?format=singles&q=zzqx');
});

test('Back from a profile brings back the form, every row and the position, with no search', async ({
	page
}) => {
	await open(page);
	await pickEddlewick(page);
	await lookIn(page).selectOption('All of Larkenfell');
	await search(page).click();
	await more(page).click();
	await expect(rows(page)).toHaveCount(PLACE_PLAYERS.length);
	await expect(rows(page).nth(20).getByRole('link')).toBeFocused();
	await expect(status(page)).toHaveText(`${PLACE_PLAYERS.length} players found`);

	const row = rows(page).nth(21).getByRole('link');
	await row.scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => scrollY);
	expect(before).toBeGreaterThan(500);
	await row.click();
	await expect(page).toHaveURL(/\/players\/P-/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	const sent = searches(page);
	await page.goBack();
	await expect(page).toHaveURL('/players?by=place');
	await expect(rows(page)).toHaveCount(PLACE_PLAYERS.length);
	await expect(city(page)).toHaveValue(EDDLEWICK);
	await expect(lookIn(page)).toHaveValue('region');
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 5);
	expect(await page.evaluate(() => scrollY)).toBeLessThan(before + 5);

	// Forward and back again, from the page itself.
	await page.goForward();
	await expect(page).toHaveURL(/\/players\/P-/);
	await page.goBack();
	await expect(rows(page)).toHaveCount(PLACE_PLAYERS.length);
	expect(sent).toEqual([]);
});

test('a reload opens the form on your own place, and nothing kept the search', async ({ page }) => {
	await open(page);
	await pickEddlewick(page);
	await name(page).fill('xan');
	await search(page).click();
	await expect(rows(page).first()).toContainText('Xanthe');
	const sent = searches(page);
	await page.reload();
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
	await expect(name(page)).toHaveValue('');
	await expect(rows(page)).toHaveCount(0);
	expect(sent).toEqual([]);
	// The mocks keep their own made-up state, players included, under their own name.
	const stored = await page.evaluate(() =>
		JSON.stringify([
			Object.entries({ ...sessionStorage }).filter(([key]) => !key.startsWith('open-mock')),
			Object.entries({ ...localStorage }),
			history.state,
			location.href
		])
	);
	expect(stored).toContain('players-by-place');
	expect(stored).not.toMatch(/eddlewick|larkenfell|xan/i);
});

test('Back between the search by place and the rankings follows the address', async ({ page }) => {
	await open(page);
	await search(page).click();
	await expect(rows(page)).toHaveCount(2);
	await openFromNav(page, 'Players');
	await expect(page).toHaveURL('/players');
	await expect(page.getByRole('heading', { name: 'Doubles rankings · Everywhere' })).toBeVisible();
	await expect(page.getByRole('radio', { name: 'Name or OPEN Code' })).toBeChecked();
	const sent = searches(page);
	await page.goBack();
	await expect(page).toHaveURL('/players?by=place');
	await expect(rows(page)).toHaveCount(2);
	await expect(page.getByRole('radio', { name: 'Place' })).toBeChecked();
	expect(sent).toEqual([]);
});

test('Back to a place, from another search by place, keeps every row and the position', async ({
	page
}) => {
	await open(page);
	await pickEddlewick(page);
	await lookIn(page).selectOption('All of Larkenfell');
	await search(page).click();
	await more(page).click();
	await expect(rows(page)).toHaveCount(PLACE_PLAYERS.length);
	await rows(page).nth(21).scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => scrollY);
	expect(before).toBeGreaterThan(500);

	// A new entry that becomes a search by place, so the form is on the page when Back goes to the
	// first one, at the same address.
	await openFromNav(page, 'Players');
	await expect(page).toHaveURL('/players');
	await page.getByRole('radio', { name: 'Place' }).click();
	await expect(page).toHaveURL('/players?by=place');
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');
	await expect(rows(page)).toHaveCount(0);

	const sent = searches(page);
	await page.goBack();
	await expect(rows(page)).toHaveCount(PLACE_PLAYERS.length);
	await expect(city(page)).toHaveValue(EDDLEWICK);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 5);
	expect(await page.evaluate(() => scrollY)).toBeLessThan(before + 5);
	expect(sent).toEqual([]);
});

test('works with the keyboard alone', async ({ page }) => {
	await page.goto('/players');
	const byName = page.getByRole('radio', { name: 'Name or OPEN Code' });
	for (let i = 0; i < 20; i++) {
		await page.keyboard.press('Tab');
		if (await byName.evaluate((el) => el === document.activeElement)) break;
	}
	await expect(byName).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('radio', { name: 'Place' })).toBeFocused();
	await expect(city(page)).toHaveValue('Zorvale, Quenmarch');

	await page.keyboard.press('Tab');
	await expect(city(page)).toBeFocused();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('edd');
	await expect(page.getByRole('option', { name: EDDLEWICK })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(city(page)).toHaveValue(EDDLEWICK);
	// Picking is not searching.
	await expect(status(page)).toHaveText('');
	await page.keyboard.press('Tab');
	await expect(lookIn(page)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(name(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(status(page)).toHaveText(`${inEddlewick} players found`);

	// A press that can't be sent puts focus on the field to fix.
	await page.keyboard.type('ki');
	await page.keyboard.press('Tab');
	await expect(search(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(name(page)).toBeFocused();
	await expect(name(page)).toHaveAccessibleDescription(
		'Type at least 3 letters of a name, or leave it empty.'
	);
});

test('after a 429 it says how long to wait, and the search by name goes on', async ({ page }) => {
	await page.addInitScript(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			return url.pathname.endsWith('/players/search') && url.searchParams.has('region')
				? new Response('{}', { status: 429, headers: { 'Retry-After': '18000' } })
				: real(input, init);
		};
	});
	await open(page);
	await search(page).click();
	await expect(status(page)).toHaveText('Too many searches. Try again in 5 hours.');
	await page.getByRole('radio', { name: 'Name or OPEN Code' }).click();
	await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill('ashd');
	await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('1 player found');
});

test('says so when the form could not load, and tries again', async ({ page, context }) => {
	await page.goto('/players');
	await expect(page.getByRole('heading', { name: 'Doubles rankings · Everywhere' })).toBeVisible();
	await context.setOffline(true);
	await page.getByRole('radio', { name: 'Place' }).click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText("The search by place didn't load.");
	await context.setOffline(false);
	await alert.getByRole('button', { name: 'Try again' }).click();
	await expect(city(page)).toBeVisible();
});

test('?by=place does nothing in Simple view', async ({ page }) => {
	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.goto('/players?by=place');
	await expect(page).toHaveTitle('Find a player · OPEN Pickleball');
	await expect(page.getByRole('searchbox', { name: 'Name or OPEN Code' })).toBeVisible();
	await expect(page.getByRole('radio')).toHaveCount(0);
	await expect(city(page)).toHaveCount(0);
});
