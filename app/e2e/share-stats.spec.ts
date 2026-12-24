import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';
import { seedThreeGameMatches } from './three-game-matches';

// The share cards for close games and the best run (frontend#805), and for comebacks and deciding
// games (frontend#918), which need more matches than the mock has, on your own Insights. The rating
// card's dialog is in share-rating.spec.ts. Runs against PUBLIC_API_MOCK=all, signed in as the
// made-up player Tamsin Vale, an adult.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const INSIGHTS = `/players/${tamsin.code}/insights`;

const CARDS = [
	{
		title: 'Share your close games',
		doubles: {
			words: 'Doubles. 5 of 8 close games won. openpb.org',
			text: 'I won 5 of 8 close games in my Doubles matches on OPEN.',
			file: 'open-doubles-close-games.png'
		},
		singles: {
			words: 'Singles. 4 of 5 close games won. openpb.org',
			text: 'I won 4 of 5 close games in my Singles matches on OPEN.',
			file: 'open-singles-close-games.png'
		}
	},
	{
		title: 'Share your best run',
		doubles: {
			words: 'Best Doubles run. 4 wins in a row. openpb.org',
			text: 'My best Doubles run on OPEN is 4 wins in a row.',
			file: 'open-doubles-best-run.png'
		},
		singles: {
			words: 'Best Singles run. 6 wins in a row. openpb.org',
			text: 'My best Singles run on OPEN is 6 wins in a row.',
			file: 'open-singles-best-run.png'
		}
	}
] as const;

const THREE_GAME_CARDS = [
	{
		title: 'Share your comebacks',
		doubles: {
			words: 'Doubles. 4 of 5 best of 3 or 5 matches won after losing game 1. openpb.org',
			text: 'After losing game 1 in a best of 3 or 5, I won 4 of 5 Doubles matches on OPEN.',
			file: 'open-doubles-comebacks.png'
		},
		singles: {
			words: 'Singles. 3 of 5 best of 3 or 5 matches won after losing game 1. openpb.org',
			text: 'After losing game 1 in a best of 3 or 5, I won 3 of 5 Singles matches on OPEN.',
			file: 'open-singles-comebacks.png'
		}
	},
	{
		title: 'Share your deciding games',
		doubles: {
			words: 'Doubles. 4 of 6 deciding games won. openpb.org',
			text: 'I won 4 of 6 deciding games in my Doubles matches on OPEN.',
			file: 'open-doubles-deciding-games.png'
		},
		singles: {
			words: 'Singles. 5 of 6 deciding games won. openpb.org',
			text: 'I won 5 of 6 deciding games in my Singles matches on OPEN.',
			file: 'open-singles-deciding-games.png'
		}
	}
] as const;

const SETS = [
	{ set: 'close games and best run', cards: CARDS, seed: async () => {} },
	{ set: 'comebacks and deciding games', cards: THREE_GAME_CARDS, seed: seedThreeGameMatches }
] as const;

type Shared = { files: { name: string; type: string; size: number }[]; text: string; url: string };

/** The share sheet: none, as in most desktop browsers, or one that records what it was given. */
async function shareSheet(page: Page, there: boolean) {
	await page.addInitScript((on) => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		const share = async (data: ShareData) => {
			w.__shared.push({
				files: (data.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })),
				text: data.text,
				url: data.url
			});
		};
		Object.defineProperty(navigator, 'canShare', {
			configurable: true,
			value: on ? () => true : undefined
		});
		Object.defineProperty(navigator, 'share', {
			configurable: true,
			value: on ? share : undefined
		});
	}, there);
}
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: Shared[] }).__shared);

const entry = (page: Page, title: string) => page.getByRole('button', { name: title, exact: true });
const anyShare = (within: Page | Locator) => within.getByRole('button', { name: /^Share your/ });
const howYouPlay = (page: Page) => page.getByRole('region', { name: 'How you play', exact: true });

for (const { set, cards, seed } of SETS) {
	for (const format of ['doubles', 'singles'] as const) {
		test(`saves each card as a PNG, in ${format}: ${set}`, async ({ page }) => {
			await shareSheet(page, false);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await seed(page);
			await page.goto(`${INSIGHTS}?format=${format}`);
			for (const card of cards) {
				const { words, file } = card[format];
				await entry(page, card.title).click();
				const dialog = page.getByRole('dialog', { name: card.title, exact: true });
				await expect(dialog.getByTestId('share-card')).toHaveAccessibleName(words);
				await expect(dialog.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
				await expect(dialog.getByTestId('share-note')).toContainText(
					"This browser can't open a share menu"
				);
				const downloading = page.waitForEvent('download');
				await dialog.getByRole('button', { name: 'Save picture' }).click();
				const download = await downloading;
				expect(download.suggestedFilename()).toBe(file);
				const bytes = await readFile((await download.path())!);
				expect(bytes.subarray(1, 4).toString()).toBe('PNG');
				expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1350]);
				await page.keyboard.press('Escape');
				await expect(dialog).toHaveCount(0);
			}
		});

		test(`shares each card only on Share, with the link and no name or code, in ${format}: ${set}`, async ({
			page
		}) => {
			await shareSheet(page, true);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await seed(page);
			await page.goto(`${INSIGHTS}?format=${format}`);
			await expect(entry(page, cards[1].title)).toBeVisible();
			const sent: string[] = [];
			page.on('request', (request) => {
				if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`);
			});
			for (const [index, card] of cards.entries()) {
				const { text, file } = card[format];
				await entry(page, card.title).click();
				const dialog = page.getByRole('dialog', { name: card.title, exact: true });
				await expect(dialog.getByRole('button', { name: 'Save picture' })).toBeEnabled();
				expect(await shared(page)).toHaveLength(index);
				await dialog.getByRole('button', { name: 'Share', exact: true }).click();
				await expect.poll(async () => (await shared(page)).length).toBe(index + 1);
				const given = (await shared(page))[index];
				expect(given).toEqual({
					files: [{ name: file, type: 'image/png', size: expect.any(Number) }],
					text,
					url: 'https://openpb.org'
				});
				expect(given.files[0].size).toBeGreaterThan(1000);
				await page.keyboard.press('Escape');
				await expect(dialog).toHaveCount(0);
			}
			expect(sent).toEqual([]);
		});
	}
}

/** The color of the picture's top left pixel: its background. */
const background = (page: Page) =>
	page
		.getByTestId('share-card')
		.locator('canvas')
		.evaluate((canvas: HTMLCanvasElement) => [
			...canvas.getContext('2d')!.getImageData(2, 2, 1, 1).data.slice(0, 3)
		]);

for (const { set, cards, seed } of SETS) {
	for (const [colorScheme, color] of [
		['light', [247, 243, 232]],
		['dark', [0, 0, 0]]
	] as const) {
		for (const width of [320, 375, 1280]) {
			test(`each card works by keyboard and fits (${colorScheme}, ${width}px): ${set}`, async ({
				page
			}) => {
				await page.emulateMedia({ colorScheme });
				await page.setViewportSize({ width, height: 800 });
				await shareSheet(page, true);
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				await seed(page);
				await page.goto(INSIGHTS);
				for (const card of cards) {
					const { words } = card.doubles;
					await entry(page, card.title).focus();
					await page.keyboard.press('Enter');
					const dialog = page.getByRole('dialog', { name: card.title, exact: true });
					const picture = dialog.getByTestId('share-card');
					await expect(picture).toHaveAccessibleName(words);
					await expect.poll(() => background(page)).toEqual(color);
					const name = dialog.getByRole('switch', { name: 'Show my name' });
					await expect(name).not.toBeChecked();
					await name.focus();
					await page.keyboard.press('Space');
					await expect(picture).toHaveAccessibleName(`Tamsin Vale. ${words}`);
					await expectNoSidewaysScroll(page);
					await expectNoAxeViolations(page, { settle: 'finite' });
					for (let i = 0; i < 6; i++) {
						await page.keyboard.press('Tab');
						expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
					}
					await page.keyboard.press('Escape');
					await expect(dialog).toHaveCount(0);
					await expect(entry(page, card.title)).toBeFocused();
					// The name is off again at the next opening.
					await page.keyboard.press('Enter');
					await expect(picture).toHaveAccessibleName(words);
					await page.keyboard.press('Escape');
					await expect(dialog).toHaveCount(0);
				}
			});
		}
	}

	for (const there of [true, false]) {
		for (const width of [320, 390]) {
			test(`the dialog does not scroll sideways at 200% text, ${width}px, ${there ? 'with' : 'without'} a share menu: ${set}`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 800 });
				await shareSheet(page, there);
				await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
				await seed(page);
				await page.goto(INSIGHTS);
				for (const { title } of cards) {
					await entry(page, title).click();
					const dialog = page.getByRole('dialog', { name: title, exact: true });
					await expect(dialog.getByRole('button', { name: 'Share', exact: true })).toHaveCount(
						there ? 1 : 0
					);
					await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
					const over = await dialog.evaluate((d) => d.scrollWidth - d.clientWidth);
					expect(over, title).toBe(0);
					await page.keyboard.press('Escape');
					await expect(dialog).toHaveCount(0);
					await page.evaluate(() => (document.documentElement.style.fontSize = ''));
				}
			});
		}
	}
}

test('has no card for comebacks and deciding games below the number they need', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(INSIGHTS);
	await expect(howYouPlay(page).getByRole('group', { name: 'Comebacks' })).toBeVisible();
	await expect(howYouPlay(page).getByRole('group', { name: 'Deciding games' })).toBeVisible();
	await expect(anyShare(howYouPlay(page))).toHaveCount(2);
});

test('has no card in the preview or on another player', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await seedThreeGameMatches(page);
	await page.goto(INSIGHTS);
	await expect(anyShare(howYouPlay(page))).toHaveCount(4);
	for (const path of [`${INSIGHTS}?preview=1`, `/players/${oren.code}/insights`]) {
		await page.goto(path);
		await expect(page.getByRole('region', { name: 'Stats' })).toBeVisible();
		await expect(page.getByTestId('rating-chart')).toBeVisible();
		await expect(anyShare(page)).toHaveCount(0);
	}
});

for (const [who, age] of [
	['under 18', 15],
	['with no birth known', null]
] as const) {
	test(`has no card for a player ${who}`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await seedThreeGameMatches(page);
		await page.goto(INSIGHTS);
		await expect(anyShare(howYouPlay(page))).toHaveCount(4);
		await page.evaluate(
			([code, years]) =>
				window.__openMock!.edit((state) => {
					const player = state.players.find((p) => p.code === code)!;
					player.birthYear = years === null ? null : new Date().getUTCFullYear() - years;
					if (years === null) player.birthMonth = null;
				}),
			[tamsin.code, age] as const
		);
		await page.goto(INSIGHTS);
		await expect(
			howYouPlay(page).getByText('You won 5 of 8 close games (62.5%).').first()
		).toBeVisible();
		await expect(anyShare(page)).toHaveCount(0);
	});
}
