import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { clientNav, expectNoAxeViolations, signIn } from './helpers';

// The share card (frontend#797): a picture drawn in the browser from a rating tile on Home.
// Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale (player@example.com, an adult).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

type Shared = {
	files: { name: string; type: string; size: number }[];
	text?: string;
	url?: string;
};

/** No share sheet, as in most desktop browsers. */
async function withoutShare(page: import('@playwright/test').Page) {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
		Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
	});
}

/** A share sheet that records what it was given. */
async function withShare(page: import('@playwright/test').Page) {
	await page.addInitScript(() => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
		Object.defineProperty(navigator, 'share', {
			configurable: true,
			value: async (data: ShareData) => {
				w.__shared.push({
					files: (data.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })),
					text: data.text,
					url: data.url
				});
			}
		});
	});
}

const entry = (page: import('@playwright/test').Page) =>
	page.getByRole('button', { name: 'Share your Doubles rating' });

test.describe('with no share sheet', () => {
	test.beforeEach(async ({ page }) => {
		await withoutShare(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await expect(page.getByTestId('ratings')).toBeVisible();
	});

	test('previews the picture, then saves it as a PNG', async ({ page }) => {
		await entry(page).click();
		const dialog = page.getByRole('dialog', { name: 'Share your Doubles rating' });
		await expect(dialog).toBeVisible();
		const card = dialog.getByTestId('share-card');
		await expect(card).toHaveAccessibleName(
			'Doubles rating 3.41. Reliability: Reliable. Demonstration rating. openpb.org'
		);
		// Only Save picture, as the filled button, and the note that says why.
		await expect(dialog.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
		await expect(dialog.getByTestId('share-note')).toContainText(
			"This browser can't open a share menu"
		);
		const downloading = page.waitForEvent('download');
		await dialog.getByRole('button', { name: 'Save picture' }).click();
		const download = await downloading;
		expect(download.suggestedFilename()).toBe('open-doubles-rating.png');
		const bytes = await readFile((await download.path())!);
		expect(bytes.subarray(1, 4).toString()).toBe('PNG');
		expect(bytes.readUInt32BE(16)).toBe(1080);
		expect(bytes.readUInt32BE(20)).toBe(1350);
		await expect(page.getByText('Picture saved.')).toBeVisible();
	});

	test('names the player only while the switch is on, and starts off each time', async ({
		page
	}) => {
		await entry(page).click();
		const dialog = page.getByRole('dialog');
		const card = dialog.getByTestId('share-card');
		const toggle = dialog.getByRole('switch', { name: 'Show my name' });
		await expect(toggle).not.toBeChecked();
		await expect(card).not.toHaveAccessibleName(/Tamsin/);
		await toggle.click();
		await expect(card).toHaveAccessibleName(/^Tamsin Vale\. Doubles rating/);
		await page.keyboard.press('Escape');
		await entry(page).click();
		await expect(page.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
	});

	test('sends nothing before Share and keeps focus in the dialog, then returns it', async ({
		page
	}) => {
		const requests: string[] = [];
		page.on('request', (request) => {
			if (request.method() !== 'GET') requests.push(`${request.method()} ${request.url()}`);
		});
		await entry(page).focus();
		await page.keyboard.press('Enter');
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await dialog.getByRole('switch', { name: 'Show my name' }).click();
		// Focus is inside the dialog, and Tab stays there.
		for (let i = 0; i < 6; i++) {
			await page.keyboard.press('Tab');
			expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
		}
		expect(requests).toEqual([]);
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect(entry(page)).toBeFocused();
	});

	test('has no accessibility violations in the dialog', async ({ page }) => {
		await entry(page).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expectNoAxeViolations(page);
	});

	test('is not on another player or on your own public page', async ({ page }) => {
		await expect(entry(page)).toBeVisible();
		await clientNav(page, `/players/${oren.code}`);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.getByRole('button', { name: /Share your/ })).toHaveCount(0);
		await clientNav(page, `/players/${tamsin.code}`);
		await expect(page.getByTestId('own-profile-note')).toBeVisible();
		await expect(page.getByRole('button', { name: /Share your/ })).toHaveCount(0);
	});
});

/** The color of the picture's top left pixel: its background. */
const background = (page: import('@playwright/test').Page) =>
	page
		.getByTestId('share-card')
		.locator('canvas')
		.evaluate((canvas: HTMLCanvasElement) => {
			const [r, g, b] = canvas.getContext('2d')!.getImageData(2, 2, 1, 1).data;
			return [r, g, b];
		});

for (const [scheme, expected] of [
	['light', [247, 243, 232]],
	['dark', [0, 0, 0]]
] as const) {
	test.describe(`in the ${scheme} theme`, () => {
		test.use({ colorScheme: scheme });

		test('draws the picture in the theme on screen', async ({ page }) => {
			await withoutShare(page);
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await entry(page).click();
			await expect(page.getByRole('dialog')).toBeVisible();
			await expect.poll(() => background(page)).toEqual(expected);
		});
	});
}

test.describe('with a share sheet', () => {
	test('offers Share and Save picture, and shares the picture with a link and no code', async ({
		page
	}) => {
		await withShare(page);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await entry(page).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Save picture' })).toBeVisible();
		await expect(dialog.getByTestId('share-note')).toContainText('Nothing leaves this device');
		expect(
			await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)
		).toEqual([]);
		await dialog.getByRole('button', { name: 'Share', exact: true }).click();
		await expect
			.poll(() =>
				page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)
			)
			.toBe(1);
		const [shared] = await page.evaluate(
			() => (window as unknown as { __shared: Shared[] }).__shared
		);
		expect(shared.url).toBe('https://openpb.org');
		expect(shared.files).toHaveLength(1);
		expect(shared.files[0]).toMatchObject({ name: 'open-doubles-rating.png', type: 'image/png' });
		expect(shared.files[0].size).toBeGreaterThan(1000);
		const everything = JSON.stringify(shared);
		expect(everything).not.toContain(tamsin.code);
		expect(everything).not.toContain('Tamsin');
	});
});
