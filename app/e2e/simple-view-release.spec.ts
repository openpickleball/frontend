import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { accountRow, mainNav, openAccountMenu, signIn } from './helpers';

// Where players find Simple view once it is released (frontend#764): the note on the standard
// Home, and the "Simple view" item in the Account menu, on a phone (the Account tab's sheet) and
// from 1024px (the side nav's menu). Made-up fixture players only.

const note = (page: Page) => page.getByTestId('simple-view-note');
const h1 = (page: Page, name: string | RegExp) =>
	page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function expectSimpleViewOn(page: Page) {
	await expect(page).toHaveURL('/simple-view');
	await expect(h1(page, 'Simple view is on')).toBeFocused();
	await expect(mainNav(page)).toHaveCount(0);
}

async function backToStandard(page: Page) {
	await page.getByRole('link', { name: 'Back to Home', exact: true }).click();
	await button(page, 'Use the standard view').click();
	await expect(page).toHaveURL('/settings');
	await expect(page.getByRole('switch', { name: 'Simple view' })).not.toBeChecked();
}

test('the Home note turns Simple view on, and does not come back once it is off', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(note(page)).toBeVisible();
	await expect(note(page).getByText('Want bigger text and buttons?')).toBeVisible();
	await button(page, 'Turn on Simple view').click();
	await expectSimpleViewOn(page);
	expect(await page.evaluate(() => localStorage.getItem('simple-view-note'))).toBe('dismissed');

	await backToStandard(page);
	await page.goto('/');
	await expect(h1(page, /./)).toBeVisible();
	await expect(button(page, 'Copy code')).toBeVisible();
	await expect(note(page)).toHaveCount(0);
});

test('No thanks hides the note, moves focus to the page title, and keeps it away after a reload', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await button(page, 'No thanks').focus();
	await page.keyboard.press('Enter');
	await expect(note(page)).toHaveCount(0);
	await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeFocused();

	await page.reload();
	await expect(button(page, 'Copy code')).toBeVisible();
	await expect(note(page)).toHaveCount(0);
	// Simple view itself is still off, and still in Settings.
	await page.goto('/settings');
	await expect(page.getByRole('switch', { name: 'Simple view' })).not.toBeChecked();
});

test('with storage blocked, No thanks hides the note for the visit and nothing breaks', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	// Every storage call for Simple view's names throws, as in a browser that blocks site data.
	// The mock backend keeps its own state in storage, so the rest still works.
	await page.addInitScript(() => {
		for (const name of ['getItem', 'setItem', 'removeItem'] as const) {
			const original = Storage.prototype[name];
			Object.defineProperty(Storage.prototype, name, {
				configurable: true,
				value(this: Storage, key: string, ...rest: string[]) {
					if (key.startsWith('simple-view')) throw new DOMException('blocked', 'SecurityError');
					return (original as (...args: string[]) => unknown).call(this, key, ...rest);
				}
			});
		}
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(note(page)).toBeVisible();
	await button(page, 'No thanks').click();
	await expect(note(page)).toHaveCount(0);
	await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeFocused();
	expect(errors).toEqual([]);
	// Opened again, the note is back: the device could not keep the choice.
	await page.reload();
	await expect(note(page)).toBeVisible();
});

test('the Account sheet on a phone turns Simple view on', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await openAccountMenu(page);
	await accountRow(page, 'Simple view').focus();
	await page.keyboard.press('Enter');
	await expectSimpleViewOn(page);
	// The sheet closed as the page changed: nothing it left blocks a tap or the scroll.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const body = await page.evaluate(() => ({
		pointer: getComputedStyle(document.body).pointerEvents,
		overflow: getComputedStyle(document.body).overflow
	}));
	expect(body).toEqual({ pointer: 'auto', overflow: 'visible' });
	await page.getByRole('link', { name: 'Back to Home', exact: true }).click();
	await expect(h1(page, /^Hello/)).toBeFocused();
	await button(page, 'Use the standard view').click();
	await expect(page).toHaveURL('/settings');
	const simpleSwitch = page.getByRole('switch', { name: 'Simple view' });
	await expect(simpleSwitch).not.toBeChecked();
	await expect(simpleSwitch).toBeFocused();
});

test('the side nav menu from 1024px turns Simple view on, by keyboard', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.getByTestId('account-button').focus();
	await page.keyboard.press('Enter');
	await expect(accountRow(page, 'Settings')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(accountRow(page, 'Simple view')).toBeFocused();
	await page.keyboard.press('Enter');
	await expectSimpleViewOn(page);
	// Turned on from the menu, the note does not come back either.
	await backToStandard(page);
	await page.goto('/');
	await expect(button(page, 'Copy code')).toBeVisible();
	await expect(note(page)).toHaveCount(0);
});
