import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	CAPTAIN_EMAIL,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { signIn, signInWithCode } from './helpers';

// High contrast mode (frontend#1040). The browser drops our backgrounds there, so these read the
// drawn pixels: a class or a computed style can say a state is there when nothing shows it.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

type Point = [x: number, y: number];
type Rgb = [number, number, number];

/** The drawn color at each point, in CSS pixels from the element's top left. */
async function pixels(target: Locator, points: Point[]): Promise<Rgb[]> {
	// The middle of the window, so no bar covers it.
	await target.evaluate((element) => element.scrollIntoView({ block: 'center' }));
	const png = await target.screenshot({ scale: 'css', animations: 'disabled' });
	return target.page().evaluate(
		async ({ base64, points }) => {
			const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
			const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
			const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
			context.drawImage(image, 0, 0);
			return points.map(([x, y]) => {
				const [r, g, b] = context.getImageData(x, y, 1, 1).data;
				return [r, g, b] as [number, number, number];
			});
		},
		{ base64: png.toString('base64'), points }
	);
}

/** The contrast theme's page color. */
const canvas = (page: Page) =>
	page.evaluate(
		() =>
			getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number) as [
				number,
				number,
				number
			]
	);

function contrast(a: Rgb, b: Rgb): number {
	const luminance = (rgb: Rgb) => {
		const [r, g, bl] = rgb.map((value) => {
			const s = value / 255;
			return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
	};
	const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (high! + 0.05) / (low! + 0.05);
}

/** A color that stands out from another one, as a part of a control must: 3 to 1. */
function expectStandsOut(color: Rgb, from: Rgb) {
	expect(contrast(color, from), `${color} on ${from}`).toBeGreaterThanOrEqual(3);
}

for (const scheme of ['light', 'dark'] as const) {
	// The app's theme is the other one, which is the hard case for what keeps our colors.
	const theme = scheme === 'light' ? 'dark' : 'light';

	test.describe(`a ${scheme} contrast theme with the ${theme} app theme`, () => {
		test.use({ colorScheme: scheme, contextOptions: { forcedColors: 'active' } });

		test.beforeEach(async ({ page }) => {
			await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
		});

		test('a switch shows on, off and its thumb', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto('/profile/privacy');
			const off = page.getByRole('switch', { name: 'Show my last name as an initial' });
			const on = page.getByRole('switch', { name: 'Stats' });
			await expect(off).not.toBeChecked();
			await expect(on).toBeChecked();
			// The middle of the thumb's two places, 20px apart.
			const places: Point[] = [
				[12, 12],
				[32, 12]
			];
			const [offThumb, offTrack] = await pixels(off, places);
			const [onTrack, onThumb] = await pixels(on, places);
			expectStandsOut(offThumb!, offTrack!);
			expectStandsOut(onThumb!, onTrack!);
			expectStandsOut(onTrack!, offTrack!);
		});

		test('the picked choice of a segmented control stands out', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto('/record');
			const group = page.getByRole('group', { name: 'Games to' });
			const picked = group.getByRole('radio', { checked: true });
			const other = group.getByRole('radio', { checked: false }).first();
			// Inside the pill's side padding, clear of the label.
			const [pickedFill] = await pixels(picked, [[8, 22]]);
			const [otherFill] = await pixels(other, [[8, 22]]);
			expectStandsOut(pickedFill!, otherFill!);
		});

		test('a status tag keeps its dot, and a pending one stays hollow', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			const tag = (name: string) =>
				page.locator('[data-slot="badge"]').filter({ hasText: name }).first();
			const page_ = await canvas(page);
			// The dot is 8px wide, 11px from the tag's left edge, in the middle of its 24px.
			const [confirmation] = await pixels(tag('Needs your confirmation'), [[15, 12]]);
			expectStandsOut(confirmation!, page_);
			const [middle, edge] = await pixels(tag('Waiting for the other team'), [
				[15, 12],
				[11, 12]
			]);
			expect(middle).toEqual(page_);
			expectStandsOut(edge!, page_);
		});

		test('the logo mark shows in the header', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			const mark = page.locator('.mark').filter({ visible: true }).first();
			await expect(mark).toBeVisible();
			const page_ = await canvas(page);
			// The top of the ball, and the hole in its middle.
			const [ball, hole] = await pixels(mark, [
				[12, 5],
				[12, 12]
			]);
			expectStandsOut(ball!, page_);
			expect(hole).toEqual(page_);
		});

		test('the unread dot shows on the bell', async ({ page }) => {
			await signInWithCode(page, CAPTAIN_EMAIL);
			await page.evaluate((email) => {
				window.__openMock!.edit((state) => {
					(state.notifications ??= []).push({
						email,
						handle: 'mock-notice-new',
						kind: 'data_export_ready',
						match: null,
						createdAt: Math.floor(Date.now() / 1000),
						readAt: null
					});
				});
			}, CAPTAIN_EMAIL);
			await page.reload();
			const dot = page.getByTestId('unread-dot').filter({ visible: true });
			await expect(dot).toBeVisible();
			const [middle] = await pixels(dot, [[5, 5]]);
			expectStandsOut(middle!, await canvas(page));
		});

		test('the bell shows when it is the current page', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			const bell = page.getByTestId('notifications-bell').filter({ visible: true });
			// The middle of the circle's left side, inside a thick border and outside a thin one.
			const side = async () => (await pixels(bell, [[2, 22]]))[0]!;
			await expect(bell).not.toHaveAttribute('aria-current', 'page');
			const page_ = await canvas(page);
			expect(await side()).toEqual(page_);
			await bell.click();
			await expect(bell).toHaveAttribute('aria-current', 'page');
			// The pointer and focus leave, so only the current look is left.
			await page.mouse.move(0, 400);
			await bell.blur();
			expectStandsOut(await side(), page_);
		});

		test('a chart and its key show in the contrast theme', async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await page.goto(`/players/${tamsin.code}/insights`);
			const history = page.getByRole('region', { name: 'Rating history' });
			const label = history.locator('svg text').first();
			await expect(label).toBeVisible();
			const page_ = await canvas(page);
			const fill = await label.evaluate(
				(text) => getComputedStyle(text).fill.match(/\d+/g)!.map(Number) as [number, number, number]
			);
			expectStandsOut(fill, page_);
			const swatch = history.getByTestId('chart-key').locator('li span').first();
			const [dot] = await pixels(swatch, [[5, 5]]);
			expectStandsOut(dot!, page_);
		});
	});
}

test.describe('the line under a tab', () => {
	test.use({ contextOptions: { forcedColors: 'active' } });

	test('is under the tab that is on, and no other', async ({ page }) => {
		await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
		await signInWithCode(page, MANAGER_EMAIL);
		await page.goto('/organizer/events/E-SEED-0002');
		const header =
			'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
		const row = `S,RALLY,Wexcombe Round,2026-10-10,Quillon Zebrast,${tamsin.code},,,Ottoline Vask,${oren.code},,,11,7,,,,,,,,`;
		await page.getByLabel('CSV file').setInputFiles({
			name: 'results.csv',
			mimeType: 'text/csv',
			buffer: Buffer.from([header, row].join('\n'))
		});
		await page.getByRole('button', { name: 'Check the file' }).click();
		const page_ = await canvas(page);
		// The lowest 2px of a tab, in the middle.
		const underside = async (tab: Locator) => {
			const box = (await tab.boundingBox())!;
			const [color] = await pixels(tab, [[Math.round(box.width / 2), Math.round(box.height) - 2]]);
			return color!;
		};
		expectStandsOut(await underside(page.getByRole('tab', { selected: true })), page_);
		expect(await underside(page.getByRole('tab', { selected: false }).first())).toEqual(page_);
	});
});
