import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, RANKING_PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// After a refused press on Check your chance (frontend#804), all of the box it goes to, its message
// and its team's name are below the top bar and above the tab bar. This covers what
// match-chance-wrong-box.spec.ts can't: that one reads the first header in the page, which is the
// side nav's and hidden on a phone, so it takes the top bar's edge to be 0. This one measures from
// the header that is drawn.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const [first, second, third] = RANKING_PLAYERS;

const PARTNER = 'Your partner: name or OPEN Code';
const FIRST = 'First opponent: name or OPEN Code';
const SECOND = 'Second opponent: name or OPEN Code';
const OPPONENT = 'Your opponent: name or OPEN Code';

const button = (page: Page) => page.getByRole('button', { name: 'Check your chance' });

async function addCode(page: Page, label: string, player: { code: string; displayName: string }) {
	await page.getByLabel(label).fill(player.code);
	await page.getByLabel(label).press('Enter');
	await expect(page.getByRole('button', { name: `Remove ${player.displayName}` })).toBeVisible();
}

/** The room between the bars. The side nav's header is in the page too, but takes no space. */
async function room(page: Page) {
	const edges = await page.evaluate(() => {
		const drawn = (selector: string) =>
			[...document.querySelectorAll(selector)]
				.map((element) => element.getBoundingClientRect())
				.filter((rect) => rect.height > 0);
		return {
			headers: drawn('header').map((rect) => rect.bottom),
			navs: drawn('nav[aria-label="Main"]').map((rect) => rect.top)
		};
	});
	expect(edges.headers, 'one header is drawn').toHaveLength(1);
	expect(edges.navs, 'one main nav is drawn').toHaveLength(1);
	expect(edges.headers[0], 'the top bar has a bottom edge').toBeGreaterThan(0);
	return { top: edges.headers[0], bottom: edges.navs[0] };
}

/** Scrolls the button up to just below the top bar, or as near to it as the page allows. */
async function buttonUnderTopBar(page: Page) {
	const { top } = await room(page);
	await button(page).evaluate((element, edge) => {
		window.scrollBy(0, element.getBoundingClientRect().top - edge - 8);
	}, top);
}

const presses = {
	tap: async (page: Page) => {
		await buttonUnderTopBar(page);
		const box = (await button(page).boundingBox())!;
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
	},
	Enter: async (page: Page) => {
		await button(page).focus();
		await buttonUnderTopBar(page);
		await page.keyboard.press('Enter');
	}
};

/** Fails while any part of these is behind a bar, and names which. */
async function expectClear(
	page: Page,
	team: 'Your team' | 'Opponents',
	message: string,
	{ withTeam = true } = {}
) {
	const { top, bottom } = await room(page);
	const group = page.getByRole('group', { name: team });
	const parts = {
		control: group.locator(':focus'),
		message: group.getByText(message),
		...(withTeam ? { team: group.getByRole('heading', { name: team }) } : {})
	};
	await expect
		.poll(async () => {
			const behind: string[] = [];
			for (const [name, part] of Object.entries(parts)) {
				const rect = (await part.boundingBox())!;
				if (rect.y < top || rect.y + rect.height > bottom) behind.push(name);
			}
			return behind;
		})
		.toEqual([]);
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/players/${tamsin.code}/insights/chance`);
	await expect(button(page)).toBeVisible();
});

for (const [how, press] of Object.entries(presses)) {
	test(`by ${how}, an empty partner box is clear of the bars`, async ({ page }) => {
		await press(page);
		await expect(page.getByLabel(PARTNER)).toBeFocused();
		await expectClear(page, 'Your team', 'Pick your partner.');
	});

	test(`by ${how}, an empty second opponent box is clear of the bars`, async ({ page }) => {
		await addCode(page, PARTNER, first);
		await addCode(page, FIRST, second);
		await press(page);
		await expect(page.getByLabel(SECOND)).toBeFocused();
		await expectClear(page, 'Opponents', 'Pick your second opponent.');
	});

	test(`by ${how}, a repeated player is clear of the bars`, async ({ page }) => {
		// A partner kept from doubles can be picked again in singles.
		await addCode(page, PARTNER, first);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await addCode(page, OPPONENT, first);
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await addCode(page, SECOND, third);
		await press(page);
		await expect(
			page
				.getByRole('group', { name: 'Opponents' })
				.getByRole('button', { name: `Remove ${first.displayName}` })
		).toBeFocused();
		await expectClear(page, 'Opponents', 'This player is already in the match.');
	});
}

for (const size of ['100%', '200%']) {
	test(`a box that has focus already is clear of the bars, at ${size} text`, async ({ page }) => {
		await page.evaluate((fontSize) => {
			document.documentElement.style.fontSize = fontSize;
		}, size);
		await page.getByLabel(PARTNER).fill('hello');
		await expect(page.getByTestId('search-note')).toBeVisible();
		await presses.tap(page);
		await expect(page.getByText('Pick your first opponent.')).toBeVisible();
		await expect(page.getByLabel(PARTNER)).toBeFocused();
		await expectClear(page, 'Your team', 'Pick a player from the list, or enter their OPEN Code.', {
			// At 200% text it does not fit with them on so short a screen.
			withTeam: size === '100%'
		});
	});
}
