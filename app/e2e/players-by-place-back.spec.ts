import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { openFromNav, signIn } from './helpers';

// Back from one search by place to another (frontend#1000). Both entries have the same address, so
// the page stays, and each entry must still show only what was left in it. Signed in as the made-up
// player Tamsin Vale, of the made-up city Zorvale.

const HOME = 'Zorvale, Quenmarch';
const EDDLEWICK = 'Eddlewick, Larkenfell, Australia';

const byPlace = (page: Page) => page.getByRole('radio', { name: 'Place' });
const city = (page: Page) => page.getByRole('combobox', { name: 'City' });
const name = (page: Page) => page.getByRole('searchbox', { name: 'Name (optional)' });
const search = (page: Page) => page.getByRole('button', { name: 'Search', exact: true });
const results = (page: Page) => page.getByTestId('place-results');
const rows = (page: Page) => results(page).getByRole('listitem');
/** The message, in the page and in the field's status for a screen reader. */
const noCities = (page: Page) => page.getByText('No cities found.');

/** A new history entry that becomes a search by place, as the Players link and a press make it. */
async function openAnother(page: Page) {
	await openFromNav(page, 'Players');
	await expect(page).toHaveURL('/players');
	await byPlace(page).click();
	await expect(page).toHaveURL('/players?by=place');
}

/** A first search by place, of the player's own city, then a second entry with a fresh form. */
async function searchThenOpenAnother(page: Page) {
	await page.goto('/players?by=place');
	await expect(city(page)).toHaveValue(HOME);
	await search(page).click();
	await expect(rows(page)).toHaveCount(2);
	await openAnother(page);
	await expect(city(page)).toHaveValue(HOME);
	await expect(rows(page)).toHaveCount(0);
}

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('Back to an entry left before the form was there shows nothing of the next one', async ({
	page,
	context
}) => {
	await openFromNav(page, 'Players');
	await expect(page.getByRole('heading', { name: 'Doubles rankings · Everywhere' })).toBeVisible();
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await context.route('**/_app/immutable/**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	await byPlace(page).click();
	await expect(page).toHaveURL('/players?by=place');
	await expect(page.getByText('Loading the search…')).toBeVisible();

	await openAnother(page);
	release();
	await expect(city(page)).toHaveValue(HOME);
	await city(page).fill('edd');
	await page.getByRole('option', { name: EDDLEWICK }).click();
	await name(page).fill('xan');
	await search(page).click();
	await expect(rows(page).first()).toContainText('Xanthe');

	await page.goBack();
	await expect(city(page)).toHaveValue(HOME);
	await expect(name(page)).toHaveValue('');
	await expect(rows(page)).toHaveCount(0);

	// The second one is still as it was left.
	await page.goForward();
	await expect(city(page)).toHaveValue(EDDLEWICK);
	await expect(name(page)).toHaveValue('xan');
	await expect(rows(page).first()).toContainText('Xanthe');
});

test('Back to a search that a reload forgot does not take the name from the next one', async ({
	page
}) => {
	await searchThenOpenAnother(page);
	await page.reload();
	await expect(city(page)).toHaveValue(HOME);
	await name(page).fill('xan');
	await page.goBack();
	await expect(name(page)).toHaveValue('');
	await expect(city(page)).toHaveValue(HOME);
	await expect(rows(page)).toHaveCount(0);
});

test("Back takes the next search's message about its city away", async ({ page }) => {
	await searchThenOpenAnother(page);
	await city(page).fill('zzzz');
	await expect(noCities(page).first()).toBeVisible();
	await page.goBack();
	await expect(rows(page)).toHaveCount(2);
	await expect(city(page)).toHaveValue(HOME);
	await expect(noCities(page)).toHaveCount(0);
});

test('Back while a typed city still waits to be looked up drops it', async ({ page }) => {
	await searchThenOpenAnother(page);
	// Both in one step, so Back always comes before the lookup starts.
	await city(page).evaluate((input: HTMLInputElement) => {
		input.focus();
		input.value = 'zzzz';
		input.dispatchEvent(new InputEvent('input', { bubbles: true }));
		history.back();
	});
	await expect(rows(page)).toHaveCount(2);
	await expect(city(page)).toHaveValue(HOME);
	// Well past the wait before a lookup.
	await page.waitForTimeout(1500);
	await expect(noCities(page)).toHaveCount(0);
});
