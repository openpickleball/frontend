import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import {
	clientNav,
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	loseSignOut,
	mainNav,
	openAccountMenu,
	accountRow,
	signIn,
	signOut,
	submitSignIn,
	tabTo
} from './helpers';

// A signed-out visitor who opens a player's link gets a welcome, the same for every code
// (frontend#897). Runs against PUBLIC_API_MOCK=all. Made-up players and codes only.

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const OREN = codeOf('oren');
const TAMSIN = codeOf('tamsin');
const PROFILE = `/players/${OREN}`;
const NEXT = `?next=${encodeURIComponent(PROFILE)}`;
/** The last character is the check, so another one there can't be right. */
const MISTYPED = OREN.slice(0, -1) + (OREN.endsWith('0') ? '1' : '0');
const CODES = {
	'a player': OREN,
	'nobody yet': buildCode('player', 'QQQ7777'),
	'an inactive player': codeOf('saul'),
	mistyped: MISTYPED,
	'no code at all': 'hello'
};
const SESSION = '/_allauth/browser/v1/auth/session';

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const welcome = (page: Page) => h1(page, 'Welcome to OPEN');
const link = (page: Page, name: string) =>
	page.getByRole('main').getByRole('link', { name, exact: true });

/** Every call to the backend from here on, as method and path. */
function calls(page: Page): string[] {
	const seen: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (/^\/(api|_allauth|oauth)\//.test(pathname)) seen.push(`${request.method()} ${pathname}`);
	});
	return seen;
}

/** Remember, from the start of every page load, each page title that was ever drawn. */
async function watchForFlash(page: Page) {
	await page.addInitScript(() => {
		const seen = ((window as unknown as { __flash: string[] }).__flash = [] as string[]);
		new MutationObserver(() => {
			const title = document.querySelector('h1')?.textContent?.trim();
			if (title && seen.at(-1) !== title) seen.push(title);
		}).observe(document, { childList: true, subtree: true, characterData: true });
	});
}
const titlesSeen = (page: Page) =>
	page.evaluate(() => (window as unknown as { __flash: string[] }).__flash);
/** Only the profile was drawn: "Player" is its title while it loads. */
async function expectNoFlash(page: Page) {
	const titles = await titlesSeen(page);
	expect(titles.length).toBeGreaterThan(0);
	expect(titles).not.toContain('Welcome to OPEN');
	expect(titles).not.toContain('Sign in');
}

test('every code gets the same page, and nothing asks about the player', async ({ browser }) => {
	const seen: Record<string, string> = {};
	for (const [name, code] of Object.entries(CODES)) {
		const context = await browser.newContext();
		const page = await context.newPage();
		const sent = calls(page);
		await page.goto(`/players/${code}`);
		await expect(welcome(page)).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(page).toHaveURL(`/players/${code}`);
		expect(sent, name).toEqual(['GET /_allauth/browser/v1/config', `GET ${SESSION}`]);
		// The whole page, header and footer too. Only where the two links go may differ.
		const body = await page.evaluate(() => {
			const copy = document.body.cloneNode(true) as HTMLElement;
			copy.querySelectorAll('script').forEach((script) => script.remove());
			copy.querySelectorAll('main a').forEach((a) => a.removeAttribute('href'));
			return copy.innerHTML;
		});
		expect(body, name).not.toContain(code);
		seen[name] = `${await page.title()}\n${body}`;
		await context.close();
	}
	for (const [name, body] of Object.entries(seen)) expect(body, name).toBe(seen['a player']);
	expect(seen['a player']).toMatch(/^Welcome · OPEN Pickleball\n/);
});

test('has no nav, and both ways on lead back to the profile', async ({ page }) => {
	await page.goto(PROFILE);
	await expect(welcome(page)).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expect(link(page, 'Sign in')).toHaveAttribute('href', `/account/login${NEXT}`);
	await link(page, 'Create account').click();
	await expect(h1(page, 'Create account')).toBeVisible();
	await expect(page).toHaveURL(`/account/signup${NEXT}`);
	await page.goBack();
	await expect(welcome(page)).toBeVisible();
	await expect(page).toHaveURL(PROFILE);
	await expect(page.locator('#svelte-announcer')).toHaveText('Welcome · OPEN Pickleball');
	await page.reload();
	await expect(welcome(page)).toBeVisible();
	await link(page, 'Sign in').click();
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await expect(page).toHaveURL(PROFILE);
	await expect(mainNav(page)).toBeVisible();
});

test('a mistyped code is not carried to Create account, and says so once signed in', async ({
	page
}) => {
	await page.goto(`/players/${MISTYPED}`);
	await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
	await link(page, 'Sign in').click();
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(`/players/${MISTYPED}`);
	await expect(welcome(page)).toHaveCount(0);
	await expect(h1(page, "We couldn't find this page")).toBeVisible();
});

test('the pages under a profile still go to Sign in', async ({ page }) => {
	for (const under of ['insights', 'compare', 'matches', 'insights/history', 'insights/partners']) {
		await page.goto(`${PROFILE}/${under}`);
		await expect(h1(page, 'Sign in')).toBeVisible();
		await expect(page).toHaveURL(
			`/account/login?next=${encodeURIComponent(`${PROFILE}/${under}`)}`
		);
	}
});

test('a signed-in player never sees the welcome', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await watchForFlash(page);
	for (const [path, name] of [
		[PROFILE, 'Oren Quill'],
		[`/players/${TAMSIN}`, 'Tamsin Vale'],
		[`/players/${TAMSIN}?preview=1`, 'Tamsin Vale']
	]) {
		await page.goto(path);
		await expect(h1(page, name)).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expectNoFlash(page);
		await expect(mainNav(page)).toBeVisible();
	}
	await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
	await page.goto(PROFILE);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await expectNoFlash(page);
	await expect(page.getByRole('link', { name: 'Back to Home' })).toBeVisible();
});

test('is the same bare page on a device with Simple view on', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('simple-view', 'on'));
	await page.goto(PROFILE);
	await expect(welcome(page)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Switch to/ })).toBeVisible();
});

test('a session that ends on a profile goes to Sign in, which says so', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, PROFILE);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await page.evaluate(() => window.__openMock!.reset());
	await clientNav(page, `/players/${codeOf('kit')}`);
	await expect(page.getByText('You were signed out.')).toBeVisible();
	await expect(h1(page, 'Sign in')).toBeVisible();
});

test('a sign out that is not confirmed keeps the welcome away', async ({ page }) => {
	await watchForFlash(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await loseSignOut(page);
	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
	const unsure = page
		.getByRole('alert')
		.filter({ hasText: "We couldn't confirm that you're signed out." });
	await expect(unsure).toBeVisible();
	await clientNav(page, PROFILE);
	await expect(page).toHaveURL('/account/sign-out');
	await expect(unsure).toBeVisible();
	expect(await titlesSeen(page)).not.toContain('Welcome to OPEN');
});

test('a player who signed out here gets Sign in at a link, and a reload gets the welcome', async ({
	page
}) => {
	await watchForFlash(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, PROFILE);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await signOut(page);
	await expect(h1(page, 'Sign in')).toBeVisible();
	const plain = await page.getByRole('main').innerText();
	// Another link keeps its own `next` for signing in.
	const next = `?next=${encodeURIComponent(`/players/${TAMSIN}`)}`;
	await clientNav(page, `/players/${TAMSIN}`);
	await expect(page).toHaveURL(`/account/login${next}`);
	expect(await page.getByRole('main').innerText(), 'no notice').toBe(plain);
	// Create account leaves it: with Back, `next` is the last player's page.
	await link(page, 'Create account').click();
	await expect(h1(page, 'Create account')).toBeVisible();
	await expect(page).toHaveURL('/account/signup');
	// From Create account over both Sign in pages, back to the profile the last player was on.
	await page.evaluate(() => history.go(-3));
	await expect(h1(page, 'Sign in')).toBeVisible();
	expect(await page.getByRole('main').innerText(), 'no notice').toBe(plain);
	await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
	expect(await titlesSeen(page)).not.toContain('Welcome to OPEN');
	await page.goto(PROFILE);
	await expect(welcome(page)).toBeVisible();
	await expect(link(page, 'Create account')).toHaveAttribute('href', `/account/signup${NEXT}`);
});

/** The session read fails from here on, in every page load. */
async function loseSession(page: Page) {
	await page.addInitScript((session) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			return url.endsWith(session) ? new Response('{}', { status: 503 }) : real(input, init);
		};
	}, SESSION);
}

/** Open the address as App Platform serves it: with its slash, which `vite preview` redirects away. */
async function gotoAsHosted(page: Page, address: string) {
	await page.route(`**${address}`, async (route) =>
		route.fulfill({
			response: await route.fetch({ url: new URL('/', route.request().url()).href })
		})
	);
	const response = await page.goto(address);
	expect(new URL(response!.url()).pathname).toBe(address);
	expect(response!.request().redirectedFrom()).toBeNull();
}

for (const [how, open] of [
	['opened directly', (page: Page) => gotoAsHosted(page, `${PROFILE}/`)],
	[
		'from a link in the app',
		async (page: Page) => {
			await page.goto('/account/login');
			await expect(h1(page, 'Sign in')).toBeVisible();
			await clientNav(page, `${PROFILE}/`);
		}
	]
] as const) {
	test(`an address that ends in a slash keeps the profile, ${how}`, async ({ page }) => {
		await open(page);
		await expect(welcome(page)).toBeVisible();
		await expect(page).toHaveURL(PROFILE);
		await expect(link(page, 'Sign in')).toHaveAttribute('href', `/account/login${NEXT}`);
		await link(page, 'Create account').click();
		await expect(page).toHaveURL(`/account/signup${NEXT}`);
	});

	// The page's load sends this visitor on, and it reads the address before SvelteKit drops the slash.
	test(`an address that ends in a slash keeps it by way of Sign in, ${how}`, async ({ page }) => {
		await loseSession(page);
		await open(page);
		await expect(page).toHaveURL(`/account/login?next=${encodeURIComponent(`${PROFILE}/`)}`);
		await link(page, 'Create account').click();
		await expect(page).toHaveURL(`/account/signup${NEXT}`);
	});
}

test('a session that could not be read goes to Sign in, which says so', async ({ page }) => {
	await loseSession(page);
	await watchForFlash(page);
	await page.goto(PROFILE);
	await expect(page.getByText("We couldn't check your sign-in.")).toBeVisible();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	expect(await titlesSeen(page)).toEqual(['Sign in']);
});

for (const scheme of ['light', 'dark'] as const) {
	test(`works by keyboard, passes axe and fits large text (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(PROFILE);
		await expect(welcome(page)).toBeVisible();
		await expect(link(page, 'Create account')).toBeInViewport({ ratio: 1 });
		await expect(link(page, 'Sign in')).toBeInViewport({ ratio: 1 });
		await expectNoAxeViolations(page);
		// One filled button. Sign in is an outline as wide, right under it.
		const box = async (name: string) => (await link(page, name).boundingBox())!;
		const [create, enter] = [await box('Create account'), await box('Sign in')];
		expect([enter.x, enter.width]).toEqual([create.x, create.width]);
		expect(enter.y).toBeGreaterThanOrEqual(create.y + create.height);
		const clear = 'rgba(0, 0, 0, 0)';
		await expect(link(page, 'Sign in')).toHaveCSS('background-color', clear);
		await expect(link(page, 'Create account')).not.toHaveCSS('background-color', clear);
		// The buttons sit in a container, so with large text on a small phone each is a rounded box with
		// less side padding, not a pill (frontend#862).
		for (const name of ['Create account', 'Sign in']) {
			await expect(link(page, name)).toHaveCSS('padding-left', '28px');
		}
		await page.setViewportSize({ width: 320, height: 800 });
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await expectNoSidewaysScroll(page);
		for (const name of ['Create account', 'Sign in']) {
			await expect(link(page, name)).toHaveCSS('padding-left', '32px');
			await expect(link(page, name)).toHaveCSS('border-top-left-radius', '48px');
		}
		await tabTo(page, link(page, 'Create account'));
		await page.keyboard.press('Tab');
		await expect(link(page, 'Sign in')).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(h1(page, 'Sign in')).toBeVisible();
	});
}
