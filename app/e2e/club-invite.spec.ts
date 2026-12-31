import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	TARNWICK_CLUB,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	openFromNav,
	signIn,
	submitSignIn
} from './helpers';

// The page a club's invite email links to (frontend#518), on a phone, against PUBLIC_API_MOCK=all.
// `organizer-invite.spec.ts` has the rules both kinds share. Made-up clubs, addresses and keys only.
// The made-up invite makes player@example.com an admin of Tarnwick Paddle Club.

const KEY = MOCK_KEYS.clubInvite;
const INVITE = `/clubs/invites/${KEY}`;
const NEXT = `?next=${encodeURIComponent(INVITE)}`;
const CLUB = 'Tarnwick Paddle Club';
const JOINED = `You are now an admin of ${CLUB}.`;
const REFUSED = "This invite can't be accepted.";
const ACCEPT = '/api/v1/clubs/invites/accept';

const accept = (page: Page) => page.getByRole('button', { name: 'Accept invite' });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const focused = (page: Page) => page.locator(':focus');

/** The entries of this tab, other than the one on screen, that hold the key. */
const left = (page: Page) =>
	page.evaluate((secret) => {
		type Entry = { url: string | null; index: number };
		const { navigation } = window as unknown as {
			navigation: { entries(): Entry[]; currentEntry: Entry };
		};
		return navigation
			.entries()
			.filter((entry) => entry.index !== navigation.currentEntry.index)
			.map((entry) => entry.url ?? '')
			.filter((url) => url.includes(secret));
	}, KEY);

/** The accepts sent, and the Referers of every call to the API. */
function watch(page: Page) {
	const accepts: string[] = [];
	const referers: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname === ACCEPT) accepts.push(request.method());
		const { referer } = request.headers();
		if (/^\/(api|_allauth)\//.test(pathname) && referer) referers.push(referer);
	});
	return { accepts, referers };
}

test('a signed-out player signs in, accepts by keyboard, and leaves no key behind', async ({
	page
}) => {
	const { accepts, referers } = watch(page);
	await page.goto(INVITE);
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(INVITE);
	await expect(page).toHaveTitle('Club invite · OPEN Pickleball');
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expectNoAxeViolations(page);
	// Opening it accepts nothing.
	expect(accepts).toEqual([]);

	await accept(page).focus();
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText(JOINED);
	await expect(link(page, 'Set up two-factor')).toBeVisible();
	await expectNoAxeViolations(page);
	expect(accepts).toEqual(['POST']);

	await link(page, 'Go to the club').click();
	await expect(page).toHaveURL(`/clubs/${TARNWICK_CLUB}/manage`);
	await expect(page.getByRole('heading', { level: 1, name: CLUB })).toBeVisible();
	await openFromNav(page, 'Organize');
	await expect(page.getByRole('link', { name: new RegExp(`^${CLUB}`) })).toBeVisible();
	expect(await left(page)).toEqual([]);
	expect(referers.filter((referer) => referer.includes(KEY))).toEqual([]);

	// The mock backend keeps its own state, with its invites, in this tab.
	const stored = await page.evaluate((secret) => {
		const stores = [localStorage, sessionStorage].map((s) => JSON.stringify({ ...s }));
		return [...stores.filter((s) => !s.includes('clubInvites')), document.cookie].filter((value) =>
			value.includes(secret)
		);
	}, KEY);
	expect(stored).toEqual([]);
});

test('the wrong account is refused, signs out, and the right one accepts, once', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(INVITE);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(REFUSED);
	await expect(page.getByRole('alert')).toContainText('ask the club for a new invite');
	await expectNoAxeViolations(page);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	expect(await left(page)).toEqual([]);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(INVITE);
	await accept(page).click();
	await expect(focused(page)).toContainText(JOINED);

	await page.goto(INVITE);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(REFUSED);
});

test('accepting new agreements never accepts the invite', async ({ page }) => {
	const { accepts } = watch(page);
	await page.goto(INVITE);
	await submitSignIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
	await expect(accept(page)).toBeVisible();
	await page.getByRole('checkbox').first().check();
	await page.getByRole('button', { name: /^(Accept|Agree)(?! invite)/ }).click();
	await expect(page.getByRole('checkbox')).toHaveCount(0);
	await expect(accept(page)).toBeVisible();
	expect(accepts).toEqual([]);
});

test('a failure says so, can be tried again, and fits 320px', async ({ page }) => {
	const { accepts } = watch(page);
	await page.setViewportSize({ width: 320, height: 700 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(INVITE);
	await expect(accept(page)).toBeVisible();
	await expectNoSidewaysScroll(page);
	await page.evaluate((path) => window.__openMock!.failNext('POST', path, 503), ACCEPT);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(/went wrong|try again/i);
	expect(accepts).toHaveLength(1);
	await accept(page).click();
	await expect(focused(page)).toContainText(JOINED);
	await expectNoSidewaysScroll(page);
});
