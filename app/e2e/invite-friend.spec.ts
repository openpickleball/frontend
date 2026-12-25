import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, mainNav, signIn, tabTo } from './helpers';

// Inviting a friend who isn't on OPEN yet (frontend#899), from the four places that search for a
// player. Runs against PUBLIC_API_MOCK=all, signed in as Tamsin Vale. Nobody is called "zzqxv".

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const LINK = `https://app.openpb.org/players/${tamsin.code}`;
const TEXT =
	"Join me on OPEN, the free, open-source pickleball rating system. Create an account and we can record our matches together. Today every rating is a pilot rating, and it can change. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then.";
const FRIEND = 'zzqxv';

const invite = (page: Page) => page.getByRole('button', { name: 'Invite them to OPEN' });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const PARTNER = 'Your partner: name or OPEN Code';
const OPPONENT = 'First opponent: name or OPEN Code';

/** A share menu that records what it was given, one that is closed or fails, or none at all. */
async function shareMenu(page: Page, how: 'shares' | 'closed' | 'fails' | 'none') {
	await page.addInitScript((how) => {
		const w = window as unknown as { __shared: ShareData[] };
		w.__shared = [];
		const set = (name: string, value: unknown) =>
			Object.defineProperty(navigator, name, { configurable: true, value });
		set('canShare', how === 'none' ? undefined : () => true);
		const share = async (data: ShareData) => {
			w.__shared.push(data);
			if (how === 'closed') throw new DOMException('Share canceled', 'AbortError');
			if (how === 'fails') throw new DOMException('Not allowed', 'NotAllowedError');
		};
		set('share', how === 'none' ? undefined : share);
	}, how);
}
const shared = (page: Page) =>
	page.evaluate(() => (window as unknown as { __shared: ShareData[] }).__shared);

/** Each place, from a signed-in page to its search box with a name typed and searched. */
const PLACES: {
	name: string;
	simple: boolean;
	look: (page: Page, text: string) => Promise<void>;
}[] = [
	{
		name: 'the record form',
		simple: false,
		look: async (page, text) => {
			await page.goto('/record');
			await page.getByRole('combobox', { name: PARTNER }).fill(text);
		}
	},
	{
		name: 'Players',
		simple: false,
		look: async (page, text) => {
			await page.goto('/players');
			await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill(text);
		}
	},
	{
		name: "Simple view's record form",
		simple: true,
		look: async (page, text) => {
			await page.goto('/record');
			await page
				.getByRole('group', { name: 'Your partner', exact: true })
				.getByRole('button', { name: 'Someone else' })
				.click();
			await page.getByRole('textbox', { name: 'Name or OPEN Code' }).fill(text);
		}
	},
	{
		name: "Simple view's Find a player",
		simple: true,
		look: async (page, text) => {
			await page.goto('/players');
			await page.getByRole('searchbox', { name: 'Name or OPEN Code' }).fill(text);
			await page.getByRole('button', { name: 'Search', exact: true }).click();
		}
	}
];

async function start(page: Page, simple = false) {
	if (simple) await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
}

for (const place of PLACES) {
	test(`${place.name} shares a fixed message and the player's link, and sends nothing itself`, async ({
		page
	}) => {
		await shareMenu(page, 'shares');
		await start(page, place.simple);
		await place.look(page, FRIEND);
		await expect(invite(page)).toBeVisible();
		await page.waitForLoadState('networkidle');
		const stored = () =>
			page.evaluate(() => [Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort()]);
		const before = await stored();
		const requests: string[] = [];
		page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));
		await invite(page).click();
		await expect.poll(() => shared(page)).toEqual([{ text: TEXT, url: LINK }]);
		expect(JSON.stringify(await shared(page))).not.toContain(FRIEND);
		await expect(invite(page)).toBeFocused();
		await expect(page.getByText('Pick a player from the list', { exact: false })).toHaveCount(0);
		expect(requests).toEqual([]);
		expect(await stored()).toEqual(before);
	});

	test(`${place.name} offers no invite after too many searches`, async ({ page }) => {
		await start(page, place.simple);
		await page.addInitScript(() => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				return url.includes('/players/search')
					? new Response('{}', { status: 429, headers: { 'Retry-After': '50' } })
					: real(input, init);
			};
		});
		await place.look(page, FRIEND);
		await expect(page.getByText(/^Too many searches/).first()).toBeVisible();
		await expect(invite(page)).toHaveCount(0);
	});

	for (const scheme of ['light', 'dark'] as const) {
		test(`${place.name} offers it accessibly, also at 200% text on a 320px phone (${scheme})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			await shareMenu(page, 'fails');
			await page.addInitScript(() => {
				const refuse = () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
				Object.defineProperty(navigator, 'clipboard', {
					configurable: true,
					value: { writeText: refuse }
				});
			});
			await start(page, place.simple);
			await place.look(page, FRIEND);
			await expect(invite(page)).toBeVisible();
			await expectNoAxeViolations(page);

			await page.setViewportSize({ width: 320, height: 640 });
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expect(invite(page)).toBeVisible();
			await expectNoSidewaysScroll(page);
			// By keyboard only, through both failures to the invite as text.
			await tabTo(page, invite(page), { max: 6 });
			await page.keyboard.press('Enter');
			const copy = page.getByRole('button', { name: 'Copy the invite' });
			await expect(copy).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(page.getByText("Couldn't copy.", { exact: false })).toBeVisible();
			await expect(page.getByTestId('invite-text')).toHaveText(`${TEXT} ${LINK}`);
			await expect(copy).toBeFocused();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page);
		});
	}
}

test('copies the invite where the device cannot share', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await shareMenu(page, 'none');
	await start(page);
	await PLACES[0].look(page, FRIEND);
	await invite(page).click();
	await expect(page.getByTestId('invite-status')).toHaveText(
		'Invite copied. Paste it in a message to them.'
	);
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${TEXT}\n${LINK}`);
});

test('says nothing when the player closes the share menu', async ({ page }) => {
	await shareMenu(page, 'closed');
	await start(page);
	await PLACES[0].look(page, FRIEND);
	await invite(page).click();
	await expect.poll(async () => (await shared(page)).length).toBe(1);
	await expect(invite(page)).toBeEnabled();
	await expect(page.getByTestId('invite-status')).toHaveText('');
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('keeps the match in the record form, also after a reload', async ({ page }) => {
	await shareMenu(page, 'shares');
	await start(page);
	await page.goto('/record');
	const partner = page.getByRole('combobox', { name: PARTNER });
	await partner.fill('oren');
	await page.getByRole('option', { name: /Oren Quill/ }).click();
	const ours = page.getByLabel("Game 1, your team's points");
	const theirs = page.getByLabel("Game 1, opponents' points");
	await ours.fill('11');
	await theirs.fill('7');
	await page.getByRole('combobox', { name: OPPONENT }).fill(FRIEND);
	await invite(page).click();
	await expect.poll(async () => (await shared(page)).length).toBe(1);

	const kept = async () => {
		await expect(page.getByRole('button', { name: `Remove ${oren.displayName}` })).toBeVisible();
		await expect(ours).toHaveValue('11');
		await expect(theirs).toHaveValue('7');
	};
	await kept();
	await page.reload();
	await kept();
	// The name that was typed is not kept.
	await expect(page.getByRole('combobox', { name: OPPONENT })).toHaveValue('');
});

test("keeps the match in Simple view's record form, also after a reload", async ({ page }) => {
	await shareMenu(page, 'shares');
	await start(page, true);
	await page.goto('/record');
	const slot = (name: string) => page.getByRole('group', { name, exact: true });
	await slot('Your partner').getByRole('button', { name: 'Oren Quill', exact: true }).click();
	const ours = slot('Game 1').getByRole('textbox', { name: 'Your team' });
	await ours.fill('11');
	await slot('Other team, first player').getByRole('button', { name: 'Someone else' }).click();
	await page.getByRole('textbox', { name: 'Name or OPEN Code' }).fill(FRIEND);
	await invite(page).click();
	await expect.poll(async () => (await shared(page)).length).toBe(1);
	await page.getByRole('button', { name: 'Go back without choosing' }).click();

	const kept = async () => {
		await expect(h1(page, 'Record a match')).toBeVisible();
		await expect(slot('Your partner').getByText('Oren Quill', { exact: true })).toBeVisible();
		await expect(ours).toHaveValue('11');
	};
	await kept();
	await page.reload();
	await kept();
});

/** Nothing covers it: it is on the screen, between the top bar and the tab bar. */
async function clearOfBars(page: Page, target: Locator) {
	const tabs = (await mainNav(page).boundingBox())!;
	const box = (await target.boundingBox())!;
	expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
	expect(box.y).toBeGreaterThanOrEqual(64);
}

test('the record form shows the button clear of the tab bar as it opens', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await start(page);
	await page.goto('/record');
	const partner = page.getByRole('combobox', { name: PARTNER });
	await partner.click();
	await partner.fill(FRIEND);
	await expect(invite(page)).toBeVisible();
	await expect(async () => {
		await clearOfBars(page, invite(page));
		await clearOfBars(page, partner);
	}).toPass({ timeout: 3000 });
	await expect(partner).toBeFocused();
});

test('with large text the box being typed in stays on screen as the invite opens', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await start(page);
	await page.goto('/record');
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	const partner = page.getByRole('combobox', { name: PARTNER });
	await partner.click();
	await partner.fill(FRIEND);
	await expect(invite(page)).toBeVisible();
	// Two frames, as the scroll that would hide it takes.
	await page.evaluate(
		() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
	);
	await clearOfBars(page, partner);
});
