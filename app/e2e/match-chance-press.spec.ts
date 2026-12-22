import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// One press of "Check your chance" while a box still has text (frontend#804). A real pointer goes
// down, waits and comes up: what the box shows once it loses focus must not move the button away
// in between.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const [first, second] = RANKING_PLAYERS;
const CHANCE = `/players/${tamsin.code}/insights/chance`;

const PARTNER = 'Your partner: name or OPEN code';
const FIRST = 'First opponent: name or OPEN code';
const SECOND = 'Second opponent: name or OPEN code';
const OPPONENT = 'Your opponent: name or OPEN code';

const button = (page: Page) => page.getByRole('button', { name: 'Check your chance' });

async function middle(page: Page) {
	await button(page).scrollIntoViewIfNeeded();
	const box = (await button(page).boundingBox())!;
	return [box.x + box.width / 2, box.y + box.height / 2] as const;
}

const presses = [
	{
		how: 'mouse press at 1280px',
		width: 1280,
		press: async (page: Page) => page.mouse.click(...(await middle(page)), { delay: 80 })
	},
	{
		how: 'mouse press at 375px',
		width: 375,
		press: async (page: Page) => page.mouse.click(...(await middle(page)), { delay: 80 })
	},
	{
		how: 'tap at 375px',
		width: 375,
		press: async (page: Page) => page.touchscreen.tap(...(await middle(page)))
	}
];

async function addCode(page: Page, label: string, player: { code: string; displayName: string }) {
	await page.getByLabel(label).fill(player.code);
	await page.getByLabel(label).press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${player.displayName}` })).toBeVisible();
}

for (const { how, width, press } of presses) {
	test.describe(how, () => {
		test.beforeEach(async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		});

		test('checks every box when one has text that is no code', async ({ page }) => {
			await page.goto(CHANCE);
			await page.getByLabel(PARTNER).fill('hello');
			await press(page);
			await expect(page.getByText('Pick your first opponent.')).toBeVisible();
			await expect(page.getByText('Pick your second opponent.')).toBeVisible();
			await expect(page.getByLabel(PARTNER)).toHaveAttribute('aria-invalid', 'true');
			await expect(page.getByLabel(PARTNER)).toBeFocused();
		});

		test('goes from a box that is right to the first one that is not', async ({ page }) => {
			await page.goto(CHANCE);
			await addCode(page, FIRST, first);
			await page.getByLabel(SECOND).fill(second.code);
			await press(page);
			await expect(page.getByText('Pick your partner.')).toBeVisible();
			await expect(page.getByLabel(PARTNER)).toBeFocused();
		});

		test('takes the code still in the last box', async ({ page }) => {
			await page.goto(`${CHANCE}?format=singles`);
			await page.getByLabel(OPPONENT).fill(oren.code);
			await press(page);
			await expect(page.getByRole('region', { name: 'No estimate yet' })).toBeVisible();
			await expect(button(page)).toBeFocused();
		});

		test('takes a press while a list of players is open', async ({ page }) => {
			await page.goto(CHANCE);
			await addCode(page, FIRST, first);
			await addCode(page, SECOND, second);
			await page.getByLabel(PARTNER).fill('quill');
			await expect(page.getByRole('option', { name: oren.displayName })).toBeVisible();
			await press(page);
			// The name was not picked from the list, so the box still needs a player.
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(page.getByLabel(PARTNER)).toHaveAttribute('aria-invalid', 'true');
			await expect(page.getByLabel(PARTNER)).toBeFocused();
		});
	});
}
