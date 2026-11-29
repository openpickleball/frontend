import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn, submitSignIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all, signed in as player@example.com (Tamsin Vale). Made-up players:
// Oren shows where he plays and his ratings, Idris keeps where he plays to himself and has no
// rating yet, and Saul's account is inactive. Every fixture player is an adult, so none keeps the
// ratings private. The mock service worker answers API calls before page.route could, so a
// ratings 404 with a found profile is covered by the browser tests of PlayerProfile instead.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = byKey('tamsin');
const oren = byKey('oren');
const idris = byKey('idris');
const saul = byKey('saul');

test('a signed-out visit goes to sign in, then back to the profile', async ({ page }) => {
	await page.goto(`/players/${oren.code}`);
	await expect(page).toHaveURL(/\/account\/login\?next=/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
});

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test("shows another player's name, code, place and ratings", async ({ page }) => {
		// The code goes as typed: the backend accepts lower case and decides.
		await page.goto(`/players/${oren.code.toLowerCase()}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
		await expect(page).toHaveTitle('Oren Quill · OPEN Pickleball');
		await expect(page.getByText(oren.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Zorvale, Quenmarch')).toBeVisible();
		await expect(page.getByRole('heading', { level: 2, name: 'Current ratings' })).toBeVisible();
		const tile = page.getByTestId('ratings').getByRole('listitem');
		await expect(tile).toContainText("Men's doubles");
		await expect(tile).toContainText('3.84');
		await expect(tile).toContainText('Reliability: 91 out of 100');
		await expect(tile.getByText('Demonstration')).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/OPEN rating/i);
	});

	test('shows no place for a player who keeps it private, with no hint it is hidden', async ({
		page
	}) => {
		await page.goto(`/players/${idris.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Idris Coldwell' })).toBeVisible();
		await expect(page.getByText(idris.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Plinthaven')).toHaveCount(0);
		await expect(page.getByTestId('player-place')).toHaveCount(0);
		await expect(
			page.getByText(
				"Idris Coldwell doesn't have a rating yet. Ratings come from confirmed matches."
			)
		).toBeVisible();
		await expect(page.locator('main')).not.toContainText(/hidden|private/i);
	});

	test("shows the not-found page for an inactive player's code", async ({ page }) => {
		await page.goto(`/players/${saul.code}`);
		await expect(
			page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
		).toBeVisible();
		await expect(page).toHaveTitle("We couldn't find this page · OPEN Pickleball");
		await expect(page.getByText('Saul Pemberly')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();
	});

	test('shows the not-found page for an unknown or malformed code', async ({ page }) => {
		for (const code of ['P-AAAA-AAAA', 'not-a-code']) {
			await page.goto(`/players/${code}`);
			await expect(
				page.getByRole('heading', { level: 1, name: "We couldn't find this page" })
			).toBeVisible();
		}
	});

	test('shows your own profile, with your city and ratings', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
		await expect(page.getByText(tamsin.code, { exact: true })).toBeVisible();
		await expect(page.getByText('Zorvale, Quenmarch')).toBeVisible();
		await expect(page.getByTestId('ratings').getByRole('listitem')).toHaveCount(2);
	});

	for (const scheme of ['light', 'dark'] as const) {
		test(`a loaded profile has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/players/${oren.code}`);
			await expect(page.getByTestId('ratings')).toBeVisible();
			const results = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		});
	}
});
