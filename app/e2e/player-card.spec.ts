import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import type { MockPlayer } from '../src/lib/mocks/store';
import { clientNav, expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// The player card (frontend#922): one picture of who a player is, shared from Home. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale, an adult with no picture.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

const opener = (page: Page) =>
	page.getByRole('button', { name: 'Share your player card', exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Share your player card' });
const card = (page: Page) => dialog(page).getByTestId('share-card');
const toggle = (page: Page, name: string) => dialog(page).getByRole('switch', { name });

/** Change what the mock holds about Tamsin, then load the page again. */
async function edit(page: Page, change: Partial<MockPlayer>) {
	await page.evaluate(
		({ code, change }) =>
			window.__openMock!.edit((state) => {
				Object.assign(
					state.players.find((player) => player.code === code)!,
					change
				);
			}),
		{ code: tamsin.code, change }
	);
	await page.reload();
	await expect(page.getByTestId('ratings')).toBeVisible();
}

/** A share sheet that records what it was given, or none, as in some desktop browsers. */
async function shareSheet(page: Page, there: boolean) {
	await page.addInitScript((there) => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		const set = (name: string, value: unknown) =>
			Object.defineProperty(navigator, name, { configurable: true, value });
		set('canShare', there ? () => true : undefined);
		set(
			'share',
			there
				? async ({ files, text, url }: ShareData) =>
						void w.__shared.push({
							files: files!.map(({ name, type }) => ({ name, type })),
							text,
							url
						})
				: undefined
		);
	}, there);
}
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared);

test('shows the exact card, sends nothing until Share, and holds no code', async ({ page }) => {
	await shareSheet(page, true);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await edit(page, { picture: { version: 's1' } });
	await page.waitForLoadState('networkidle');
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.method()));

	await opener(page).click();
	await expect(card(page)).toHaveAccessibleName(
		/^Profile picture\. Tamsin Vale\. Doubles rating 3\.41\. Reliability: Reliable\. \d+ matches, .*Demonstration ratings?\. openpb\.org$/
	);
	await toggle(page, 'Show my name').click();
	await expect(card(page)).not.toHaveAccessibleName(/Tamsin/);
	await expect(dialog(page).getByTestId('share-note')).toContainText('never shows your OPEN Code');
	expect(await shared(page)).toEqual([]);
	await dialog(page).getByRole('button', { name: 'Share', exact: true }).click();
	await expect
		.poll(() => shared(page))
		.toEqual([
			{
				files: [{ name: 'open-player-card.png', type: 'image/png' }],
				text: expect.stringMatching(/^My player card on OPEN\. The rating/),
				url: 'https://openpb.org'
			}
		]);
	expect(await card(page).getAttribute('aria-label')).not.toContain(tamsin.code);
	expect(requests.filter((method) => method !== 'GET')).toEqual([]);
});

test('another tab signs in as someone else: no stats for the old card, and the page follows', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(opener(page)).toBeVisible();
	await page.waitForLoadState('networkidle');
	// Every description the card gets from here on.
	await page.evaluate(() => {
		const seen: string[] = [];
		Object.assign(window, { __cards: seen });
		new MutationObserver(() => {
			const words = document
				.querySelector('[data-testid="share-card"]')
				?.getAttribute('aria-label');
			if (words) seen.push(words);
		}).observe(document.body, { subtree: true, childList: true, attributes: true });
	});
	// The cookie is the other account's now. This page still shows Tamsin.
	await page.evaluate((email) => {
		window.__openMock!.edit((state) => {
			state.session!.email = email;
		});
	}, oren.accountEmail);
	await opener(page).click();
	await expect(page.getByRole('heading', { level: 1, name: oren.displayName })).toBeVisible();
	const cards = await page.evaluate(() => (window as unknown as { __cards: string[] }).__cards);
	expect(cards.filter((words) => words.includes('Tamsin'))).not.toEqual([]);
	expect(cards.filter((words) => /matches|best run/.test(words))).toEqual([]);

	// The button is Oren's own now, with stats, and needs no reload.
	await expect(dialog(page)).toHaveCount(0);
	await opener(page).click();
	await expect(toggle(page, 'Show my stats')).toBeChecked();
	await expect(card(page)).toHaveAccessibleName(new RegExp(`^${oren.displayName}\\. .*matches`));
});

test('saves the card as a PNG where the device cannot share', async ({ page }) => {
	await shareSheet(page, false);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await opener(page).click();
	await expect(toggle(page, 'Show my stats')).toBeChecked();
	const downloading = page.waitForEvent('download');
	await dialog(page).getByRole('button', { name: 'Save picture' }).click();
	const download = await downloading;
	expect(download.suggestedFilename()).toBe('open-player-card.png');
	const bytes = await readFile((await download.path())!);
	expect(bytes.subarray(1, 4).toString()).toBe('PNG');
	expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1350]);
});

test("is not before 18, without a birth date, on another player's page or in the preview", async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(opener(page)).toBeVisible();
	await clientNav(page, `/players/${oren.code}`);
	await expect(page.getByRole('heading', { level: 1, name: oren.displayName })).toBeVisible();
	await expect(page.getByTestId('ratings')).toBeVisible();
	await expect(opener(page)).toHaveCount(0);
	await clientNav(page, `/players/${tamsin.code}`);
	await expect(page.getByTestId('own-profile-note')).toBeVisible();
	await expect(page.getByTestId('ratings')).toBeVisible();
	await expect(opener(page)).toHaveCount(0);

	await clientNav(page, '/');
	await expect(opener(page)).toBeVisible();
	// The same player with the same ratings: only the birth changes.
	await edit(page, { birthYear: new Date().getUTCFullYear() - 15 });
	await expect(opener(page)).toHaveCount(0);
	await edit(page, { birthYear: null, birthMonth: null });
	await expect(opener(page)).toHaveCount(0);
	await edit(page, { birthYear: tamsin.birthYear, birthMonth: tamsin.birthMonth });
	await expect(opener(page)).toBeVisible();
});

/** The picture's top left pixel, its background, and one at the foot, on the ball. */
const ground = (page: Page) =>
	card(page)
		.locator('canvas')
		.evaluate((canvas: HTMLCanvasElement) =>
			[2, 1340].map((y) => [...canvas.getContext('2d')!.getImageData(2, y, 1, 1).data.slice(0, 3)])
		);

for (const [scheme, expected] of [
	[
		'light',
		[
			[247, 243, 232],
			[186, 212, 70]
		]
	],
	[
		'dark',
		[
			[0, 0, 0],
			[5, 5, 5]
		]
	]
] as const) {
	for (const width of [320, 375, 1280]) {
		test(`works by keyboard, fits and is accessible: ${scheme}, ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await page.emulateMedia({ colorScheme: scheme });
			await shareSheet(page, true);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await edit(page, { picture: { version: 's1' } });
			await expectNoSidewaysScroll(page);
			await opener(page).focus();
			await page.keyboard.press('Enter');
			await expect(dialog(page)).toBeVisible();
			await expect(toggle(page, 'Show my stats')).toBeVisible();
			await expect.poll(() => ground(page)).toEqual(expected);
			await tabTo(page, toggle(page, 'Show my city and region'));
			await page.keyboard.press('Space');
			await expect(card(page)).toHaveAccessibleName(
				new RegExp(`^Profile picture\\. .*${tamsin.city}, ${tamsin.region}\\. Doubles`)
			);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await expectNoSidewaysScroll(page);
			for (const one of await dialog(page).getByRole('switch').all()) {
				const box = (await one.boundingBox())!;
				expect(box.x + box.width).toBeLessThanOrEqual(width);
			}
			await page.keyboard.press('Escape');
			await expect(dialog(page)).toHaveCount(0);
			await expect(opener(page)).toBeFocused();
		});
	}
}
