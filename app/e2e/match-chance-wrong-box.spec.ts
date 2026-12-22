import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// A refused press on Check your chance goes to the first box that is wrong (frontend#804). On a
// short phone that box can be behind the top bar, so the page has to bring it into view, with its
// message and its team's name, between the top bar and the tab bar.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const [first, second, third] = RANKING_PLAYERS;
const CHANCE = `/players/${tamsin.code}/insights/chance`;

const PARTNER = 'Your partner: name or OPEN code';
const FIRST = 'First opponent: name or OPEN code';
const SECOND = 'Second opponent: name or OPEN code';
const OPPONENT = 'Your opponent: name or OPEN code';
const TWICE = 'This player is already in the match.';

type Player = { code: string; displayName: string };

const button = (page: Page) => page.getByRole('button', { name: 'Check your chance' });

async function addCode(page: Page, label: string, player: Player) {
	await page.getByLabel(label).fill(player.code);
	await page.getByLabel(label).press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${player.displayName}` })).toBeVisible();
}

const pickFormat = (page: Page, name: 'Doubles' | 'Singles') =>
	page.getByRole('radio', { name }).click();

/** Scrolls the button as near to the top bar as the page allows, so the boxes go behind it. */
async function buttonUnderTopBar(page: Page) {
	await button(page).evaluate((element) => {
		const bar = document.querySelector('header')!.getBoundingClientRect().bottom;
		window.scrollBy(0, element.getBoundingClientRect().top - bar - 8);
	});
}

const presses = {
	tap: async (page: Page) => {
		await buttonUnderTopBar(page);
		const box = (await button(page).boundingBox())!;
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
	},
	mouse: async (page: Page) => {
		await buttonUnderTopBar(page);
		const box = (await button(page).boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	},
	Enter: async (page: Page) => {
		await button(page).focus();
		await buttonUnderTopBar(page);
		await page.keyboard.press('Enter');
	}
};

/**
 * What of the focused control, its message and its team's name is not between the bars. The
 * control has 4px of room for its focus ring, and nothing may be drawn over its middle.
 */
async function hidden(page: Page, message: string, withTeam: boolean): Promise<string[]> {
	return page.evaluate(
		([text, team]) => {
			const top = document.querySelector('header')!.getBoundingClientRect().bottom;
			const tabs = [...document.querySelectorAll('nav[aria-label="Main"]')].find(
				(nav) => nav.getBoundingClientRect().height > 0
			)!;
			const bottom = tabs.getBoundingClientRect().top;
			const control = document.activeElement!;
			const box = control.getBoundingClientRect();
			const group = control.closest('[role="group"]');
			const error = [...(group?.querySelectorAll('[data-slot="field-error"]') ?? [])].find(
				(element) => element.textContent!.includes(text)
			);
			const inside = (element: Element | null | undefined, room = 0) => {
				if (!element) return false;
				const rect = element.getBoundingClientRect();
				return rect.top - room >= top && rect.bottom + room <= bottom;
			};
			const drawn = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
			return [
				...(inside(control, 4) && drawn && control.contains(drawn) ? [] : ['the control']),
				...(inside(error) ? [] : ['the message']),
				...(!team || inside(group?.querySelector('h2')) ? [] : ["the team's name"])
			];
		},
		[message, withTeam] as const
	);
}

const seen = (page: Page, message: string, withTeam = true) =>
	expect
		.poll(() => hidden(page, message, withTeam), { message: 'hidden behind a bar' })
		.toEqual([]);

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CHANCE);
	await expect(button(page)).toBeVisible();
});

for (const [how, press] of Object.entries(presses)) {
	test.describe(`by ${how}`, () => {
		test('an empty partner box shows', async ({ page }) => {
			await press(page);
			await expect(page.getByLabel(PARTNER)).toBeFocused();
			await seen(page, 'Pick your partner.');
		});

		test('an empty first opponent box shows', async ({ page }) => {
			await addCode(page, PARTNER, first);
			await press(page);
			await expect(page.getByLabel(FIRST)).toBeFocused();
			await seen(page, 'Pick your first opponent.');
		});

		test('an empty second opponent box shows', async ({ page }) => {
			await addCode(page, PARTNER, first);
			await addCode(page, FIRST, second);
			await press(page);
			await expect(page.getByLabel(SECOND)).toBeFocused();
			await seen(page, 'Pick your second opponent.');
		});

		test('an empty opponent box shows in singles', async ({ page }) => {
			await pickFormat(page, 'Singles');
			await expect(page.getByLabel(OPPONENT)).toBeVisible();
			await press(page);
			await expect(page.getByLabel(OPPONENT)).toBeFocused();
			await seen(page, 'Pick your opponent.');
		});

		test('a first opponent who is your partner too shows', async ({ page }) => {
			await addCode(page, PARTNER, first);
			await pickFormat(page, 'Singles');
			await addCode(page, OPPONENT, first);
			await pickFormat(page, 'Doubles');
			await addCode(page, SECOND, third);
			await press(page);
			const remove = page
				.getByRole('group', { name: 'Opponents' })
				.getByRole('button', { name: `Remove ${first.displayName}` });
			await expect(remove).toBeFocused();
			await seen(page, TWICE);
		});

		test('a player picked for both opponents shows', async ({ page }) => {
			await addCode(page, PARTNER, first);
			await addCode(page, SECOND, second);
			await pickFormat(page, 'Singles');
			await addCode(page, OPPONENT, second);
			await pickFormat(page, 'Doubles');
			await press(page);
			const remove = page
				.getByRole('group', { name: 'Opponents' })
				.getByRole('button', { name: `Remove ${second.displayName}` })
				.last();
			await expect(remove).toBeFocused();
			await seen(page, TWICE);
		});
	});
}

for (const how of ['tap', 'mouse'] as const) {
	test(`by ${how}, a box that has focus already shows`, async ({ page }) => {
		await page.getByLabel(PARTNER).fill('hello');
		await expect(page.getByTestId('search-note')).toBeVisible();
		await presses[how](page);
		await expect(page.getByText('Pick your first opponent.')).toBeVisible();
		await expect(page.getByLabel(PARTNER)).toBeFocused();
		await seen(page, 'Pick a player from the list, or enter their OPEN code.');
	});
}

test('at 200% text, the box and its message show', async ({ page }) => {
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	await presses.tap(page);
	await expect(page.getByLabel(PARTNER)).toBeFocused();
	// The team's name does not fit with them on so short a screen.
	await seen(page, 'Pick your partner.', false);
});

for (const size of ['100%', '200%']) {
	test(`the text for estimates that are off shows, at ${size} text`, async ({ page }) => {
		await page.evaluate((fontSize) => {
			document.documentElement.style.fontSize = fontSize;
		}, size);
		await addCode(page, PARTNER, first);
		await addCode(page, FIRST, second);
		await addCode(page, SECOND, third);
		await page.evaluate(() =>
			window.__openMock!.edit((state) => {
				state.predictionsOff = true;
			})
		);
		await presses.tap(page);
		const off = page.getByText("Estimates aren't available yet.");
		await expect(off).toBeFocused();
		await expect
			.poll(async () => {
				const text = (await off.boundingBox())!;
				const top = (await page.getByRole('banner').boundingBox())!;
				const tabs = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
				return text.y >= top.y + top.height && text.y + text.height <= tabs.y;
			})
			.toBe(true);
	});
}
