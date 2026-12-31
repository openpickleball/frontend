import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	CARETAKER_EMAIL,
	CLUBS,
	GRANTED_CLUB,
	MOCK_PASSWORD,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import {
	clientNav,
	expectNavCurrent,
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	signIn,
	signInWithCode,
	tabTo
} from './helpers';

// A club's page for signed-in players (frontend#993). Runs against PUBLIC_API_MOCK=all, mostly as
// Tamsin Vale (player@example.com), who is no admin of a club. Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const NAME = 'Juniper Court Club';
const OTHER = `/clubs/${UNGRANTED_CLUB}`;
const OTHER_NAME = 'Marshwalk Racquet Club';
const LINK = `https://app.openpb.org${CLUB}`;

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const manage = (page: Page) => page.getByRole('link', { name: 'Manage club' });
const report = (page: Page) => button(page, 'Report this club');
const down = (page: Page) => page.getByTestId('club-taken-down');

const takeDown = (page: Page, code: string) =>
	page.evaluate(
		([clubs, code]) =>
			window.__openMock!.edit((state) => {
				state.clubs = clubs.map((club) => ({ ...club, takenDown: club.code === code }));
			}),
		[structuredClone([...CLUBS]), code] as const
	);

/** From here on, the app's `method` calls to exactly `path` get this answer. */
const answer = (page: Page, method: string, path: string, status: number, retryAfter = '') =>
	page.evaluate(
		([method, path, status, retryAfter]) => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const request = new Request(input, init);
				if (request.method !== method || new URL(request.url).pathname !== path) {
					return real(input, init);
				}
				if (status === 0) throw new TypeError('Failed to fetch');
				const headers = retryAfter ? { 'Retry-After': retryAfter } : undefined;
				return Response.json({ code: 'made_up', message: 'Made up.' }, { status, headers });
			};
		},
		[method, path, status, retryAfter] as const
	);

/** The device's share menu, or none. What it was given is in `__shared`. */
const shareMenu = (page: Page, how: 'works' | 'fails' | 'none') =>
	page.addInitScript((how) => {
		const shared: ShareData[] = [];
		Object.assign(window, { __shared: shared });
		const share = async (data: ShareData) => {
			shared.push(data);
			if (how === 'fails') throw new DOMException('Not allowed', 'NotAllowedError');
		};
		const set = (name: string, value: unknown) =>
			Object.defineProperty(navigator, name, { configurable: true, value });
		set('canShare', how === 'none' ? undefined : () => true);
		set('share', how === 'none' ? undefined : share);
	}, how);
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared);

test('any signed-in player gets the club, with a report and no way to manage it', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, CLUB);
	await expect(h1(page, NAME)).toBeVisible();
	await expect(page.getByText('Brindlequay, North Fen')).toBeVisible();
	await expect(page.getByText("OPEN hasn't verified this club.")).toBeVisible();
	await expect(page).toHaveTitle(`${NAME} · OPEN Pickleball`);
	await expectNavCurrent(page, 'Home');
	await expect(report(page)).toBeVisible();
	await expect(manage(page)).toHaveCount(0);
	await expect(down(page)).toHaveCount(0);
});

test('an admin goes on to manage the club, and can come back', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(CLUB);
	await expect(h1(page, NAME)).toBeVisible();
	await expect(report(page)).toHaveCount(0);
	await manage(page).click();
	await expect(page).toHaveURL(`${CLUB}/manage`);
	await expect(button(page, 'Edit')).toBeVisible();
	await expectNavCurrent(page, 'Organize');
	await page.goBack();
	await expect(h1(page, NAME)).toBeVisible();
	await expect(page).toHaveURL(CLUB);
});

test('an account with no player gets the club without the report', async ({ page }) => {
	await signIn(page, CARETAKER_EMAIL, MOCK_PASSWORD);
	await page.goto(OTHER);
	await expect(h1(page, OTHER_NAME)).toBeVisible();
	await expect(button(page, 'Share')).toBeVisible();
	await expect(report(page)).toHaveCount(0);
});

test('an unknown code and a club OPEN took down give the same not found page', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await takeDown(page, UNGRANTED_CLUB);
	const seen: string[] = [];
	for (const path of ['/clubs/C-NONE-0000', OTHER]) {
		await page.goto(path);
		await expect(h1(page, "We couldn't find this page")).toBeVisible();
		await expect(page).toHaveURL(path);
		seen.push(`${await page.title()}\n${await page.getByRole('main').innerText()}`);
	}
	expect(seen[1]).toBe(seen[0]);
	expect(seen[0]).not.toMatch(/club|taken|report/i);
	await page.goto(CLUB);
	await expect(h1(page, NAME)).toBeVisible();
});

test('a failed read says so, and Try again shows the club', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.evaluate((path) => {
		const real = window.fetch;
		let failed = false;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : input, location.href);
			if (failed || url.pathname !== path) return real(input, init);
			failed = true;
			return new Response('{}', { status: 500 });
		};
	}, `/api/v1${CLUB}`);
	await clientNav(page, CLUB);
	await expect(page.getByRole('alert')).toContainText("We can't load this club right now.");
	await button(page, 'Try again').click();
	await expect(h1(page, NAME)).toBeFocused();
});

test('its admin reads that OPEN took it down, here and on the admin page', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await takeDown(page, GRANTED_CLUB);
	await page.goto(CLUB);
	await expect(h1(page, NAME)).toBeVisible();
	await expect(down(page)).toHaveText(
		"OPEN took this club's page down. Only its admins can see it."
	);
	await expect(button(page, 'Share')).toHaveCount(0);
	expect(await page.getByRole('main').innerText()).not.toMatch(/report/i);
	await manage(page).click();
	await expect(page).toHaveURL(`${CLUB}/manage`);
	await expect(down(page)).toBeVisible();
	expect(await page.getByRole('main').innerText()).not.toMatch(/report/i);
	await button(page, 'Edit').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('City (optional)').fill('Saltmere');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByRole('alert')).toContainText('took this club down');
});

test('a refused edit tells an admin whose app was open that the club is down', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(`${CLUB}/manage`);
	await expect(h1(page, NAME)).toBeVisible();
	await takeDown(page, GRANTED_CLUB);
	await expect(down(page)).toHaveCount(0);

	await button(page, 'Edit').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('City (optional)').fill('Saltmere');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByRole('alert')).toContainText('took this club down');
	// The clubs are read again behind the dialog, which keeps what was typed.
	await expect(down(page)).toHaveCount(1);
	await expect(dialog.getByLabel('City (optional)')).toHaveValue('Saltmere');
});

test('the admin page follows what the club page read, by links inside the app', async ({
	page
}) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await takeDown(page, GRANTED_CLUB);
	await clientNav(page, CLUB);
	await expect(down(page)).toBeVisible();
	await manage(page).click();
	await expect(page).toHaveURL(`${CLUB}/manage`);
	await expect(h1(page, NAME)).toBeVisible();
	await expect(down(page)).toBeVisible();
});

test('Share gives the link and a fixed text, never the name', async ({ page }) => {
	await shareMenu(page, 'works');
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CLUB);
	await button(page, 'Share').click();
	await expect.poll(() => shared(page)).toEqual([{ text: 'A pickleball club on OPEN', url: LINK }]);
	await expect(page.getByTestId('share-status')).toBeEmpty();
});

for (const how of ['fails', 'none'] as const) {
	test(`the link is copied when the share menu is not there: ${how}`, async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await shareMenu(page, how);
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(CLUB);
		await button(page, 'Share').click();
		if (how === 'fails') {
			await expect(page.getByRole('alert')).toHaveText(
				"We couldn't open the share menu. Copy the link instead."
			);
			await button(page, 'Copy link').click();
		}
		await expect(page.getByTestId('share-status')).toHaveText('Link copied.');
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
	});
}

test('reports a club with the keyboard, then has the answer after a reload', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const open = async () => {
		await page.goto(OTHER);
		await tabTo(page, report(page));
		await page.keyboard.press('Enter');
		await expect(page.getByRole('dialog').getByText(`Club: ${OTHER_NAME}`)).toBeVisible();
	};
	const send = async () => {
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Space');
		await expect(
			page.getByRole('radio', { name: "It's a duplicate of another club" })
		).toBeChecked();
		await tabTo(page, button(page, 'Send report'));
		await page.keyboard.press('Enter');
	};
	await open();
	await expectNoAxeViolations(page, { settle: 'finite' });
	await send();
	const sent = page.getByText('You reported this club. OPEN Moderators will review it.');
	await expect(sent).toBeFocused();
	await expect(report(page)).toHaveCount(0);
	// For the rest of the visit, also after another page.
	await clientNav(page, CLUB);
	await expect(report(page)).toBeVisible();
	await clientNav(page, OTHER);
	await expect(sent).toBeVisible();

	await open();
	await send();
	await expect(
		page.getByText('You already have an open report on this club. OPEN Moderators will review it.')
	).toBeFocused();
});

for (const [status, retryAfter, text] of [
	[404, '', "This club can't be reported now."],
	[429, '3600', "You've sent too many reports today. Try again in 1 hour."],
	[500, '', "We couldn't send the report. Try again."],
	[0, '', 'This needs a connection. Check it, then try again.']
] as const) {
	test(`says what became of a report: ${status}`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(OTHER);
		await expect(report(page)).toBeVisible();
		await answer(page, 'POST', `/api/v1${OTHER}/reports`, status, retryAfter);
		await report(page).click();
		await page.getByRole('radio', { name: 'Something else' }).click();
		await button(page, 'Send report').click();
		await expect(page.getByText(text)).toBeVisible();
		const open = status !== 404;
		await expect(page.getByRole('dialog')).toHaveCount(open ? 1 : 0);
		if (open) await expect(button(page, 'Send report')).toBeEnabled();
		else await expect(report(page)).toHaveCount(0);
	});
}

for (const scheme of ['light', 'dark'] as const) {
	for (const layout of ['standard', 'simple'] as const) {
		test(`fits 320px and passes axe: ${layout} layout, ${scheme}`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width: 320, height: 700 });
			await signInWithCode(page, WARDEN_EMAIL);
			if (layout === 'simple') {
				await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
			}
			for (const state of ['up', 'down']) {
				if (state === 'down') await takeDown(page, GRANTED_CLUB);
				for (const [path, name] of [
					[CLUB, NAME],
					...(state === 'up' ? [[OTHER, OTHER_NAME]] : [])
				]) {
					await page.goto(path);
					await expect(h1(page, name)).toBeVisible();
					await expectNoSidewaysScroll(page);
					await expectNoAxeViolations(page, { settle: 'finite' });
				}
			}
			await page.goto('/clubs/C-NONE-0000');
			await expect(h1(page, "We couldn't find this page")).toBeVisible();
			await expect(page.getByRole('link', { name: /^Back to home$/i })).toHaveCount(1);
		});
	}
}
