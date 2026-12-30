import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import {
	CLUBS,
	GRANTED_CLUB,
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import {
	clientNav,
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	fillSignup,
	mainNav,
	signIn,
	signOut,
	submitSignIn,
	tabTo
} from './helpers';

// A signed-out visitor who opens a club's link gets the welcome, the same for every code, and comes
// back to the club after Sign in or Create account (frontend#993). What the two kinds of link share
// is in profile-welcome.spec.ts and signup-profile-link.spec.ts. Runs against PUBLIC_API_MOCK=all.
// Made-up clubs, codes and addresses only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const NAME = 'Juniper Court Club';
const NEXT = `?next=${encodeURIComponent(CLUB)}`;
/** The last character is the check, so another one there can't be right. */
const MISTYPED = GRANTED_CLUB.slice(0, -1) + (GRANTED_CLUB.endsWith('0') ? '1' : '0');
const LINE =
	'To see the club, come back to this page to sign in. You can also open its link again.';
const NEW_EMAIL = 'new.player@example.com';
const PASSWORD = 'a-long-enough-pass';

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const welcome = (page: Page) => h1(page, 'Welcome to OPEN');
const link = (page: Page, name: string) =>
	page.getByRole('main').getByRole('link', { name, exact: true });

test('every code gets the same page, and nothing asks about the club', async ({ browser }) => {
	const codes = {
		'a club': GRANTED_CLUB,
		'a club OPEN took down': UNGRANTED_CLUB,
		'no club': buildCode('club', 'QQQ7777'),
		mistyped: MISTYPED,
		'no code at all': 'hello'
	};
	const seen: Record<string, string> = {};
	for (const [name, code] of Object.entries(codes)) {
		const context = await browser.newContext();
		const page = await context.newPage();
		await page.goto('/account/login');
		await expect(h1(page, 'Sign in')).toBeVisible();
		await page.evaluate(
			([clubs, down]) =>
				window.__openMock!.edit((state) => {
					state.clubs = clubs.map((club) => ({ ...club, takenDown: club.code === down }));
				}),
			[structuredClone([...CLUBS]), UNGRANTED_CLUB] as const
		);
		const sent: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (/^\/(api|_allauth|oauth)\//.test(pathname)) sent.push(`${request.method()} ${pathname}`);
		});
		await page.goto(`/clubs/${code}`);
		await expect(welcome(page)).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(page).toHaveURL(`/clubs/${code}`);
		expect(sent, name).toEqual(['GET /_allauth/browser/v1/auth/session']);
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
	for (const [name, body] of Object.entries(seen)) expect(body, name).toBe(seen['a club']);
	expect(seen['a club']).toMatch(/^Welcome · OPEN Pickleball\n/);
	expect(seen['a club']).toContain('Club pages are only for signed-in players.');
	expect(seen['a club']).not.toContain('Player profiles');
});

test('the address keeps its query, which is only for the page', async ({ page }) => {
	const address = `${CLUB}?format=singles&ref=poster`;
	await page.goto(address);
	await expect(welcome(page)).toBeVisible();
	await page.waitForLoadState('networkidle');
	await expect(page).toHaveURL(address);
});

test('has no nav, and Sign in leads back to the club', async ({ page }) => {
	await page.goto(CLUB);
	await expect(welcome(page)).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expect(link(page, 'Create account')).toHaveAttribute('href', `/account/signup${NEXT}`);
	await link(page, 'Sign in').click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(h1(page, NAME)).toBeVisible();
	await expect(page).toHaveURL(CLUB);
	await expect(mainNav(page)).toBeVisible();
});

test('a new player signs up from a club link and lands on the club', async ({ page }) => {
	// Lower case and a query: only the address built from the code goes along, through each page.
	await page.goto(`/clubs/${GRANTED_CLUB.toLowerCase()}?next=//evil.example`);
	await link(page, 'Create account').click();
	await expect(page).toHaveURL(`/account/signup${NEXT}`);
	await link(page, 'Sign in').click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await link(page, 'Create account').click();
	await expect(page).toHaveURL(`/account/signup${NEXT}`);
	await fillSignup(page, NEW_EMAIL, PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(h1(page, 'Check your email')).toBeVisible();
	await expect(page.getByText(LINE, { exact: true })).toBeVisible();
	await expectNoAxeViolations(page);

	// The mock keeps its state per tab, so the emailed key is used from this page, as another tab would.
	const status = await page.evaluate(async (to) => {
		const { key } = window
			.__openMock!.mail()
			.findLast((sent) => sent.to === to && sent.kind === 'verify_email')!;
		const token = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? '';
		const response = await fetch('/_allauth/browser/v1/auth/email/verify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
			body: JSON.stringify({ key })
		});
		return response.status;
	}, NEW_EMAIL);
	expect(status, 'verified, and still signed out').toBe(401);
	await link(page, 'Go to sign in').click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await submitSignIn(page, NEW_EMAIL, PASSWORD);
	await expect(page).toHaveURL(CLUB);
	await expect(h1(page, NAME)).toBeVisible();
});

test('only a well-formed club address is carried to Create account', async ({ page }) => {
	for (const next of [
		`/clubs/${MISTYPED}`,
		'/clubs/new',
		`${CLUB}/manage`,
		`https://evil.example${CLUB}`,
		`//evil.example${CLUB}`,
		`/..//evil.example${CLUB}`,
		'/clubs/%2F%2Fevil.example'
	]) {
		await page.goto(`/account/login?next=${encodeURIComponent(next)}`);
		await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
	}
});

test('the other pages under /clubs keep their own rules', async ({ page }) => {
	for (const path of ['/clubs/new', `${CLUB}/manage`, `${CLUB}/admins`, `${CLUB}/organizers`]) {
		await page.goto(path);
		await expect(h1(page, 'Sign in')).toBeVisible();
		await expect(page).toHaveURL(`/account/login?next=${encodeURIComponent(path)}`);
	}
	const invite = `/clubs/invites/${MOCK_KEYS.clubInvite}`;
	await page.goto(invite);
	await expect(h1(page, 'Sign in')).toBeVisible();
	await expect(link(page, 'Create account')).toHaveAttribute(
		'href',
		`/account/signup?next=${encodeURIComponent(invite)}`
	);
});

test('a sign out on the club leaves it behind for the next account', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, CLUB);
	await expect(h1(page, NAME)).toBeVisible();
	await signOut(page);
	await expect(page).toHaveURL('/account/login');
	// Its link then opens Sign in, not the welcome, and Create account starts afresh.
	await clientNav(page, CLUB);
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
	await page.goto('/account/login');
	await submitSignIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL('/');
});

test('after a session that ended on a club, Create account starts afresh', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, CLUB);
	await expect(h1(page, NAME)).toBeVisible();
	await page.evaluate(() => window.__openMock!.reset());
	await clientNav(page, `/clubs/${UNGRANTED_CLUB}`);
	await expect(page.getByText('You were signed out.')).toBeVisible();
	await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
});

for (const scheme of ['light', 'dark'] as const) {
	test(`works by keyboard, passes axe and fits large text (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 800 });
		await page.goto(CLUB);
		await expect(welcome(page)).toBeVisible();
		await expectNoAxeViolations(page);
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await expectNoSidewaysScroll(page);
		await tabTo(page, link(page, 'Create account'));
		await page.keyboard.press('Tab');
		await expect(link(page, 'Sign in')).toBeFocused();
	});
}
