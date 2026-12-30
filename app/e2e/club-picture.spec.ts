import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	CLUBS,
	GRANTED_CLUB,
	MOCK_PASSWORD,
	VERIFIED_EMAIL,
	WARDEN_EMAIL,
	type FixtureClub
} from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, signIn, signInWithCode, tabTo } from './helpers';

// A club's picture (frontend#993), under PUBLIC_API_MOCK=all: its admin sets it on the club's admin
// page, and every signed-in player sees it on the club's page. Every picture is a generated shape,
// never a photo (hard rule 1). Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const MANAGE = `${CLUB}/manage`;
const NAME = 'Juniper Court Club';
const PATH = `/api/v1/clubs/${GRANTED_CLUB}/picture`;
// The crop encodes a 1024 x 1024 JPEG on Save, which takes a few seconds in headless Chromium.
const SAVE_TIMEOUT = 20_000;

const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: NAME });
const section = (page: Page) => page.getByRole('region', { name: 'Club picture' });
const button = (page: Page, name: string) => section(page).getByRole('button', { name });
const image = (scope: Locator) => scope.locator('img[data-slot="avatar-image"]');
const cropDialog = (page: Page) => page.getByRole('dialog', { name: 'Crop the picture' });

/** Change the club in the mocks. */
const editClub = (page: Page, fields: Partial<FixtureClub>) =>
	page.evaluate(
		([clubs, code, fields]) =>
			window.__openMock!.edit((state) => {
				state.clubs = (state.clubs ?? clubs).map((club) =>
					club.code === code ? { ...club, ...fields } : club
				);
			}),
		[structuredClone([...CLUBS]), GRANTED_CLUB, fields] as const
	);

/** A made-up landscape PNG: two colored blocks, drawn on a canvas in the page. */
async function madeUpPng(page: Page) {
	const bytes = await page.evaluate(async () => {
		const canvas = new OffscreenCanvas(800, 600);
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = '#2f7d4f';
		ctx.fillRect(0, 0, 400, 600);
		ctx.fillStyle = '#e0b030';
		ctx.fillRect(400, 0, 400, 600);
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		return Array.from(new Uint8Array(await blob.arrayBuffer()));
	});
	return { name: 'made-up.png', mimeType: 'image/png', buffer: Buffer.from(bytes) };
}

/** Press `name` with the keyboard and choose the made-up picture. */
async function choose(page: Page, name: string) {
	const file = await madeUpPng(page);
	const chooser = page.waitForEvent('filechooser');
	await button(page, name).press('Enter');
	await (await chooser).setFiles(file);
	await expect(cropDialog(page)).toBeVisible();
	return cropDialog(page);
}

async function save(page: Page) {
	const dialog = cropDialog(page);
	await dialog.getByRole('button', { name: 'Save' }).press('Enter');
	await expect(dialog).toHaveCount(0, { timeout: SAVE_TIMEOUT });
}

test('an admin adds, changes and removes the picture, and the club page follows', async ({
	page
}) => {
	await signInWithCode(page, WARDEN_EMAIL);
	const header = async () => {
		await page.goto(CLUB);
		await expect(h1(page)).toBeVisible();
		return image(page.getByRole('main'));
	};
	await expect(await header()).toHaveCount(0);

	await page.goto(MANAGE);
	await tabTo(page, button(page, 'Add a picture'), { max: 40 });
	await choose(page, 'Add a picture');
	await save(page);
	await expect(page.getByText('Picture saved')).toBeVisible();
	await expect(button(page, 'Change picture')).toBeFocused();
	await expect(image(section(page))).toHaveAttribute('src', new RegExp(`^${PATH}/.+/512$`));
	await expect(image(section(page))).toBeVisible();
	const shown = await header();
	await expect(shown).toBeVisible();
	const first = (await shown.getAttribute('src'))!;
	expect(first).toMatch(new RegExp(`^${PATH}/.+/128$`));

	await page.goto(MANAGE);
	await choose(page, 'Change picture');
	await save(page);
	await expect(await header()).toBeVisible();
	await expect(image(page.getByRole('main'))).not.toHaveAttribute('src', first);

	await page.goto(MANAGE);
	await button(page, 'Remove picture').press('Enter');
	const ask = page.getByRole('alertdialog', { name: "Remove the club's picture?" });
	await ask.getByRole('button', { name: 'Remove' }).press('Enter');
	await expect(ask).toHaveCount(0);
	await expect(section(page).getByText('JC', { exact: true })).toBeVisible();
	await expect(button(page, 'Add a picture')).toBeFocused();
	await expect(await header()).toHaveCount(0);
	await expect(page.getByText('JC', { exact: true })).toBeVisible();
});

test('Cancel sends nothing, and blocked uploads take the button away', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await editClub(page, { pictureBlocked: true });
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().endsWith(PATH)) sent.push(request.url());
	});
	await page.goto(MANAGE);
	const dialog = await choose(page, 'Add a picture');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toHaveCount(0);
	expect(sent).toHaveLength(0);

	await choose(page, 'Add a picture');
	await save(page);
	const alert = section(page).getByRole('alert');
	await expect(alert).toHaveText('OPEN Moderators have stopped picture uploads for this club.');
	await expect(alert).toBeFocused();
	await expect(section(page).getByRole('button')).toHaveCount(0);
	expect(sent).toHaveLength(1);
});

test('a lost answer says so, and shows the picture that was saved', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(MANAGE);
	await expect(section(page)).toBeVisible();
	await page.evaluate((path) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			const answer = await real(request);
			if (new URL(request.url).pathname === path) throw new TypeError('Failed to fetch');
			return answer;
		};
	}, PATH);
	await choose(page, 'Add a picture');
	await save(page);
	await expect(section(page).getByRole('alert')).toHaveText(
		"We can't tell if that worked. The club shows here as OPEN has it now."
	);
	await expect(image(section(page))).toBeVisible();
});

/** Open `path` in one layout, with a picture on the club. */
async function openWithPicture(page: Page, path: string, layout: 'standard' | 'simple') {
	await editClub(page, { picture: { version: 'm1' } });
	if (layout === 'simple') await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.goto(path);
	await expect(image(page.getByRole('main'))).toBeVisible();
	await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveCount(
		layout === 'simple' ? 1 : 0
	);
}

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`the section and the crop have no axe violations (${layout}, ${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await signInWithCode(page, WARDEN_EMAIL);
			await openWithPicture(page, MANAGE, layout);
			await expect(image(section(page))).toBeVisible();
			await expectNoAxeViolations(page);
			await choose(page, 'Change picture');
			await expectNoAxeViolations(page, { include: '[role="dialog"]', settle: 'finite' });
		});

		test(`the club's page and the report have no axe violations (${layout}, ${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await openWithPicture(page, CLUB, layout);
			await expectNoAxeViolations(page);
			await page.getByRole('button', { name: 'Report picture' }).click();
			await expect(page.getByRole('dialog', { name: 'Report this picture' })).toBeVisible();
			await expectNoAxeViolations(page, { include: '[role="dialog"]', settle: 'finite' });
		});
	}
}

test('a player reports the picture once', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openWithPicture(page, CLUB, 'standard');
	const report = page.getByRole('button', { name: 'Report picture' });
	const dialog = page.getByRole('dialog', { name: 'Report this picture' });
	const send = async (reason: string) => {
		await dialog.getByRole('radio', { name: reason }).click();
		await dialog.getByRole('button', { name: 'Send report' }).click();
	};
	await report.click();
	await send("It shows a person who shouldn't be in it");
	await expect(page.getByText('Thanks. OPEN Moderators will review this picture.')).toBeVisible();
	await expect(dialog).toHaveCount(0);
	await report.click();
	await send('Something else');
	await expect(dialog.getByRole('alert')).toHaveText(
		"You already have an open report on this club's picture. OPEN Moderators will review it."
	);
});
