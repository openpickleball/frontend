import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { mainNav, savePlayer, signIn } from './helpers';
import { MOCK_PASSWORD, PICTURE_PLAYER, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';

// Profile pictures (frontend#273), under PUBLIC_API_MOCK=all. Tamsin Vale has no picture and may
// add one. Kit Ashdown has a made-up picture that signed-in players see. Every picture here is a
// generated shape, never a photo (hard rule 1).

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const kit = PICTURE_PLAYER;

const UPLOAD = '/api/v1/me/player/picture';

// The crop encodes a 1024 x 1024 JPEG on Save, which takes a few seconds in headless Chromium.
const SAVE_TIMEOUT = 20_000;

/** A made-up landscape PNG: two colored blocks and a circle, drawn on a canvas in the page. */
async function madeUpPng(page: Page): Promise<Buffer> {
	const bytes = await page.evaluate(async () => {
		const canvas = new OffscreenCanvas(800, 600);
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = '#2f7d4f';
		ctx.fillRect(0, 0, 400, 600);
		ctx.fillStyle = '#e0b030';
		ctx.fillRect(400, 0, 400, 600);
		ctx.fillStyle = '#20305f';
		ctx.beginPath();
		ctx.arc(400, 300, 150, 0, Math.PI * 2);
		ctx.fill();
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		return Array.from(new Uint8Array(await blob.arrayBuffer()));
	});
	return Buffer.from(bytes);
}

/** Every POST to the upload route this page sends, counted as it goes. */
function countUploads(page: Page) {
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && new URL(request.url()).pathname === UPLOAD) {
			sent.push(request.url());
		}
	});
	return sent;
}

function section(page: Page): Locator {
	return page
		.getByRole('main')
		.locator('section')
		.filter({ has: page.getByRole('heading', { level: 2, name: 'Profile picture' }) });
}

/** The avatar image inside `scope`, if the avatar shows one. */
function avatarImage(scope: Locator): Locator {
	return scope.locator('img[data-slot="avatar-image"]');
}

/** The Account tab in the phone's tab bar. */
function accountTab(page: Page): Locator {
	return mainNav(page).getByRole('button', { name: 'Account' });
}

/** Choose the made-up PNG in Profile details and wait for the crop dialog. */
async function chooseFile(page: Page, png: Buffer): Promise<Locator> {
	await section(page)
		.locator('input[type="file"]')
		.setInputFiles({ name: 'made-up.png', mimeType: 'image/png', buffer: png });
	const dialog = page.getByRole('dialog', { name: 'Crop your picture' });
	await expect(dialog).toBeVisible();
	return dialog;
}

async function expectNoAxeViolations(page: Page, include: string) {
	const results = await new AxeBuilder({ page })
		.include(include)
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

test.describe('your own picture', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	});

	test('adds, changes and removes a picture, and the header and Account tab follow', async ({
		page
	}) => {
		const uploads = countUploads(page);
		const png = await madeUpPng(page);

		// Before: initials everywhere, and "Add a picture".
		await expect(accountTab(page)).toBeVisible();
		await expect(avatarImage(accountTab(page))).toHaveCount(0);
		await page.goto('/profile/details');
		await expect(section(page)).toBeVisible();
		await expect(avatarImage(section(page))).toHaveCount(0);
		await expect(section(page).getByRole('button', { name: 'Change picture' })).toHaveCount(0);
		await expect(section(page).getByRole('button', { name: 'Remove picture' })).toHaveCount(0);
		await expect(section(page).getByRole('button', { name: 'Add a picture' })).toBeVisible();

		// Add: crop with a drag, the arrow keys and the zoom, then Save.
		const dialog = await chooseFile(page, png);
		await expectNoAxeViolations(page, '[role="dialog"]');
		const frame = dialog.getByRole('img', {
			name: 'Picture position. Use the arrow keys to move it.'
		});
		const box = (await frame.boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 5 });
		await page.mouse.up();
		await frame.focus();
		await page.keyboard.press('ArrowLeft');
		const zoom = dialog.getByRole('slider', { name: 'Zoom' });
		await expect(zoom).toHaveValue('1');
		await zoom.fill('2');
		await expect(zoom).toHaveValue('2');
		await zoom.focus();
		await page.keyboard.press('ArrowRight');
		await expect(zoom).toHaveValue('2.1');
		expect(uploads).toHaveLength(0);

		await dialog.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Picture saved')).toBeVisible({ timeout: SAVE_TIMEOUT });
		await expect(dialog).toHaveCount(0);
		expect(uploads).toHaveLength(1);

		const first = avatarImage(section(page));
		await expect(first).toBeVisible();
		await expect(first).toHaveAttribute(
			'src',
			new RegExp(`/players/${tamsin.code}/picture/.+/512$`)
		);
		await expect(first).toHaveAttribute('alt', '');
		const firstSrc = (await first.getAttribute('src'))!;
		await expect(section(page).getByRole('button', { name: 'Change picture' })).toBeVisible();
		await expect(section(page).getByRole('button', { name: 'Remove picture' })).toBeVisible();

		// The Account tab shows the small picture without a reload.
		await expect(avatarImage(accountTab(page))).toBeVisible();
		await expect(avatarImage(accountTab(page))).toHaveAttribute('src', /\/128$/);

		// Home's header shows it too.
		await mainNav(page).getByRole('link', { name: 'Home', exact: true }).click();
		await expect(page).toHaveURL(/\/$/);
		const header = avatarImage(page.getByRole('main'));
		await expect(header).toBeVisible();
		await expect(header).toHaveAttribute(
			'src',
			new RegExp(`/players/${tamsin.code}/picture/.+/128$`)
		);
		// Your own picture has nothing to report, on Home or on your own profile page.
		await expect(page.getByRole('button', { name: 'Report picture' })).toHaveCount(0);
		await page.goto(`/players/${tamsin.code}`);
		await expect(avatarImage(page.getByRole('main'))).toBeVisible();
		await expect(page.getByRole('button', { name: 'Report picture' })).toHaveCount(0);

		// Change: a new picture, at a new address.
		await page.goto('/profile/details');
		await section(page).getByRole('button', { name: 'Change picture' }).click();
		const again = await chooseFile(page, png);
		await again.getByRole('button', { name: 'Save' }).click();
		await expect(again).toHaveCount(0, { timeout: SAVE_TIMEOUT });
		expect(uploads).toHaveLength(2);
		await expect(avatarImage(section(page))).toBeVisible();
		await expect(avatarImage(section(page))).not.toHaveAttribute('src', firstSrc);

		// Remove: it asks first, then the initials come back everywhere.
		await section(page).getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await expect(ask).toBeVisible();
		const removed = page.waitForRequest(
			(request) => request.method() === 'DELETE' && new URL(request.url()).pathname === UPLOAD
		);
		await ask.getByRole('button', { name: 'Remove' }).click();
		await removed;
		await expect(page.getByText('Picture removed')).toBeVisible();
		await expect(ask).toHaveCount(0);
		await expect(avatarImage(section(page))).toHaveCount(0);
		await expect(section(page).getByText('TV', { exact: true })).toBeVisible();
		await expect(section(page).getByRole('button', { name: 'Add a picture' })).toBeFocused();
		await expect(avatarImage(accountTab(page))).toHaveCount(0);

		await mainNav(page).getByRole('link', { name: 'Home', exact: true }).click();
		await expect(page.getByRole('heading', { level: 1, name: tamsin.displayName })).toBeVisible();
		await expect(avatarImage(page.getByRole('main'))).toHaveCount(0);
	});

	test('Cancel on the crop sends nothing', async ({ page }) => {
		const uploads = countUploads(page);
		const png = await madeUpPng(page);
		await page.goto('/profile/details');
		const dialog = await chooseFile(page, png);
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toHaveCount(0);

		// Escape closes it the same way, after the same file is chosen again.
		const again = await chooseFile(page, png);
		await page.keyboard.press('Escape');
		await expect(again).toHaveCount(0);

		await expect(section(page).getByRole('button', { name: 'Add a picture' })).toBeVisible();
		await expect(avatarImage(section(page))).toHaveCount(0);
		expect(uploads).toHaveLength(0);
	});

	test('the Profile picture privacy switch changes who sees it, and keeps it after a reload', async ({
		page
	}) => {
		await page.goto('/profile/privacy');
		const picture = page.getByRole('switch', { name: 'Profile picture' });
		await expect(picture).toBeChecked();
		await expect(page.locator('#privacy-picture-state')).toHaveText('Signed-in players');

		await savePlayer(page, () => picture.click());
		await expect(picture).not.toBeChecked();
		await expect(page.locator('#privacy-picture-state')).toHaveText('Only me');

		await page.reload();
		await expect(page.getByRole('switch', { name: 'Profile picture' })).not.toBeChecked();
		await page.getByRole('switch', { name: 'Profile picture' }).focus();
		await page.keyboard.press('Space');
		await expect(page.getByRole('switch', { name: 'Profile picture' })).toBeChecked();
	});
});

test.describe("another player's picture", () => {
	test('reports it once, and a second report says it is already reported', async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(`/players/${kit.code}`);
		await expect(page.getByRole('heading', { level: 1, name: kit.displayName })).toBeVisible();
		const picture = avatarImage(page.getByRole('main'));
		await expect(picture).toBeVisible();
		await expect(picture).toHaveAttribute('src', `/api/v1/players/${kit.code}/picture/s1/128`);

		const report = page.getByRole('button', { name: 'Report picture' });
		await report.click();
		const dialog = page.getByRole('dialog', { name: 'Report this picture' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(
			`Your report goes to OPEN Moderators, not to ${kit.displayName}. They won't know who reported it.`
		);
		for (const reason of [
			'Sexual content',
			'Violence or hate',
			"This isn't the player",
			'Something else'
		]) {
			await expect(dialog.getByRole('radio', { name: reason })).not.toBeChecked();
		}
		await expectNoAxeViolations(page, '[role="dialog"]');

		const sent = page.waitForRequest(
			(request) =>
				request.method() === 'POST' &&
				new URL(request.url()).pathname === `/api/v1/players/${kit.code}/picture/reports`
		);
		await dialog.getByRole('radio', { name: "This isn't the player" }).click();
		await dialog.getByRole('button', { name: 'Send report' }).click();
		// The mock's service worker answers the request, so Playwright sees no body: the mock tests
		// check the reason it sends.
		await sent;
		await expect(page.getByText('Thanks. OPEN Moderators will review this picture.')).toBeVisible();
		await expect(dialog).toHaveCount(0);

		// Again: the mock keeps one open report per reporter, so this one is a 409.
		await report.click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('radio', { name: 'Something else' }).click();
		await dialog.getByRole('button', { name: 'Send report' }).click();
		await expect(
			dialog
				.getByRole('alert')
				.getByText('You already reported this picture. OPEN Moderators will review it.')
		).toBeVisible();
		await expect(dialog).toBeVisible();
	});
});
