import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	LINK_HANDLES,
	MOCK_KEYS,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	accountRow,
	clientNav,
	expectNoAxeViolations,
	loseSignOut,
	openAccountMenu,
	signIn,
	submitSignIn
} from './helpers';

// What comes after a sign out the backend did not confirm (frontend#652): no way round the notice, a
// reload, another try, an invite, and what stays on the device. Made-up players and keys only.

const SIGN_OUT = '/account/sign-out';
const SESSION = '/_allauth/browser/v1/auth/session';
const INVITE = `/organizer/invites/${MOCK_KEYS.organizerInvite}`;
const NEXT = `?next=${encodeURIComponent(INVITE)}`;
const TAMSIN = PLAYERS.find((p) => p.key === 'tamsin')!;
const OREN = PLAYERS.find((p) => p.key === 'oren')!;

const unsure = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "We couldn't confirm that you're signed out." });
const still = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "You're still signed in." });
const again = (page: Page) => page.getByRole('button', { name: 'Try signing out again' });
const signInTitle = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' });

async function pressSignOut(page: Page) {
	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
}

/** Signed in, then a sign out that got no answer. Returns what brings the connection back. */
async function lostSignOut(page: Page) {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	const back = await loseSignOut(page);
	await pressSignOut(page);
	await expect(unsure(page)).toBeVisible();
	await expect(page).toHaveURL(SIGN_OUT);
	return back;
}

/** Nothing on the page says whose account it is. */
async function expectNoAccount(page: Page) {
	const html = await page.content();
	for (const [what, value] of [
		['name', TAMSIN.displayName],
		['code', TAMSIN.code],
		['email', VERIFIED_EMAIL]
	]) {
		expect(html.includes(value), what).toBe(false);
	}
	await expect(page.getByRole('navigation')).toHaveCount(0);
}

const sideways = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The entries of this tab, other than the one on screen, that hold `secret`. */
const left = (page: Page, secret: string) =>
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
	}, secret);

test('a server error is not a sign out either', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.evaluate((path) => window.__openMock!.failNext('DELETE', path, 503), SESSION);
	await pressSignOut(page);
	await expect(unsure(page)).toBeFocused();
	await expect(page).toHaveURL(SIGN_OUT);
	// The next try reaches the backend.
	await again(page).click();
	await expect(signInTitle(page)).toBeVisible();
});

test('no way in the app gets round the notice', async ({ page }) => {
	const back = await lostSignOut(page);
	await page.goBack();
	await expect(page).toHaveURL(SIGN_OUT);
	await expect(unsure(page)).toBeVisible();
	for (const path of ['/account/login', '/account/signup', '/', `/players/${OREN.code}`]) {
		await clientNav(page, path);
		await expect(page).toHaveURL(SIGN_OUT);
		await expect(unsure(page)).toBeVisible();
		await expect(signInTitle(page)).toHaveCount(0);
		await expect(page.getByText(OREN.displayName)).toHaveCount(0);
	}
	await expectNoAccount(page);
	// Another lost try says so again.
	await again(page).click();
	await expect(unsure(page)).toBeFocused();
	await expect(page).toHaveURL(SIGN_OUT);
	await back();
});

test('a later try that works goes to Sign in, and a reload stays there', async ({ page }) => {
	const back = await lostSignOut(page);
	await back();
	await again(page).click();
	await expect(signInTitle(page)).toBeVisible();
	await expect(page).toHaveURL('/account/login');
	await page.reload();
	await expect(signInTitle(page)).toBeVisible();
	await page.goto('/matches');
	await expect(page).toHaveURL(/\/account\/login/);
	await page.goto(SIGN_OUT);
	await expect(page).toHaveURL('/account/login');
});

test('a reload says that the player is still signed in, and shows nothing of the account', async ({
	page
}) => {
	await lostSignOut(page);
	await page.reload();
	await expect(still(page)).toBeVisible();
	await expect(page).toHaveURL(SIGN_OUT);
	await expect(unsure(page)).toHaveCount(0);
	await page.waitForLoadState('networkidle');
	await expectNoAccount(page);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(signInTitle(page)).toBeVisible();
	await page.goto('/matches');
	await expect(page).toHaveURL(/\/account\/login/);
});

test('a reload after the back button does not open the page before', async ({ page }) => {
	await lostSignOut(page);
	await page.goBack();
	await expect(page).toHaveURL(SIGN_OUT);
	await page.reload();
	await expect(still(page)).toBeVisible();
	await expectNoAccount(page);
});

test('a player who is still signed in can stay signed in', async ({ page }) => {
	await lostSignOut(page);
	await page.reload();
	await page.getByRole('link', { name: 'Stay signed in' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1, name: TAMSIN.displayName })).toBeVisible();
});

test('a reload with no answer still says that the sign out is not confirmed', async ({ page }) => {
	await lostSignOut(page);
	// From the next load on, reading the session and signing out get no answer.
	await page.addInitScript((path) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (url.pathname === path) throw new TypeError('made-up lost connection');
			return real(input, init);
		};
		addEventListener('made-up-online', () => (window.fetch = real), { once: true });
	}, SESSION);
	await page.reload();
	await expect(unsure(page)).toBeVisible();
	await expect(page).toHaveURL(SIGN_OUT);
	await expectNoAccount(page);
	await again(page).click();
	await expect(unsure(page)).toBeFocused();

	// The connection is back, and the session is still there. No page may open before a try works.
	await page.evaluate(() => dispatchEvent(new Event('made-up-online')));
	await clientNav(page, '/matches');
	await expect(page).toHaveURL(SIGN_OUT);
	await expect(unsure(page)).toBeVisible();
	await again(page).click();
	await expect(signInTitle(page)).toBeVisible();
});

for (const lost of [true, false]) {
	test(`the terms notice on an invite keeps it for the next sign in (${lost ? 'lost' : 'confirmed'})`, async ({
		page
	}) => {
		await page.goto(INVITE);
		await submitSignIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
		const notice = page.getByTestId('agreements-notice');
		await expect(notice).toBeVisible();
		const back = lost ? await loseSignOut(page) : null;
		await notice.getByRole('button', { name: 'Sign out' }).click();
		if (back) {
			await expect(unsure(page)).toBeVisible();
			await expect(page).toHaveURL(`${SIGN_OUT}${NEXT}`);
			expect(await left(page, MOCK_KEYS.organizerInvite)).toEqual([]);
			await back();
			await again(page).click();
		}
		await expect(page).toHaveURL(`/account/login${NEXT}`);
		expect(await left(page, MOCK_KEYS.organizerInvite)).toEqual([]);
		await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await expect(page).toHaveURL(INVITE);
	});

	test(`the terms notice on a link request drops it (${lost ? 'lost' : 'confirmed'})`, async ({
		page
	}) => {
		await signIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
		await page.goto(`/link/consent?request=${LINK_HANDLES.platform}`);
		const notice = page.getByTestId('agreements-notice');
		await expect(notice).toBeVisible();
		if (lost) await loseSignOut(page);
		await notice.getByRole('button', { name: 'Sign out' }).click();
		await expect(page).toHaveURL(lost ? SIGN_OUT : '/account/login');
		if (lost) await expect(unsure(page)).toBeVisible();
		expect(await left(page, LINK_HANDLES.platform)).toEqual([]);
	});
}

test('the ended consent page keeps its notice when the player comes back to it', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await clientNav(page, `/link/consent?request=${LINK_HANDLES.platform}`);
	await loseSignOut(page);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL('/link/consent');
	await expect(unsure(page)).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(SIGN_OUT);
	await clientNav(page, '/link/consent');
	await expect(page).toHaveURL('/link/consent');
	await expect(unsure(page)).toBeVisible();
	await expect(page.getByText("You're signed out.", { exact: true })).toHaveCount(0);
});

/** What this device keeps of a player: kept record forms, and unsent matches in IndexedDB. */
const kept = (page: Page) =>
	page.evaluate(async () => {
		const drafts = Object.keys(sessionStorage).filter((key) => key.includes('record-draft'));
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('open-offline');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		let matches = 0;
		for (const name of db.objectStoreNames) {
			matches += await new Promise<number>((resolve, reject) => {
				const count = db.transaction(name).objectStore(name).count();
				count.onsuccess = () => resolve(count.result);
				count.onerror = () => reject(count.error);
			});
		}
		db.close();
		return { drafts: drafts.length, matches };
	});

for (const lost of [false, true]) {
	test(`a sign out leaves no unsent match and no kept record form (${lost ? 'after a lost try' : 'at once'})`, async ({
		page,
		context
	}) => {
		// From 1024px the account menu opens on every page, so nothing has to load while offline.
		await page.setViewportSize({ width: 1280, height: 800 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto('/record');
		await expect(page.getByTestId('chip')).toHaveText(TAMSIN.code);
		await context.setOffline(true);
		await page.getByRole('radio', { name: 'Singles' }).click();
		const opponent = page.getByLabel('Your opponent: name or OPEN Code');
		await opponent.fill(OREN.code);
		await opponent.blur();
		await page.getByLabel("Game 1, your team's points").fill('11');
		await page.getByLabel("Game 1, opponents' points").fill('4');
		await page.getByRole('button', { name: 'Record and confirm score' }).click();
		await expect(page.getByTestId('queue-waiting')).toContainText('1 match waiting to send');

		// Then a form that is only begun, and still open when the player signs out.
		await clientNav(page, '/record');
		await page.getByLabel("Game 1, your team's points").fill('7');
		await expect.poll(() => kept(page)).toEqual({ drafts: 1, matches: 1 });

		// The sign out alone gets through, so the match can't be sent first.
		const back = lost ? await loseSignOut(page) : null;
		await page.evaluate(() => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (url.includes('/api/v1/')) throw new TypeError('made-up lost connection');
				return real(input, init);
			};
		});
		await context.setOffline(false);
		expect(await kept(page)).toEqual({ drafts: 1, matches: 1 });
		await pressSignOut(page);
		await page.getByRole('button', { name: 'Sign out and delete' }).click();
		if (back) {
			await expect(unsure(page)).toBeVisible();
			expect(await kept(page)).toEqual({ drafts: 0, matches: 0 });
			await page.reload();
			await page.getByRole('button', { name: 'Sign out', exact: true }).click();
		}
		await expect(signInTitle(page)).toBeVisible();
		await page.reload();
		await expect(signInTitle(page)).toBeVisible();
		expect(await kept(page)).toEqual({ drafts: 0, matches: 0 });
	});
}

for (const scheme of ['dark', 'light'] as const) {
	test(`the sign-out page is accessible and fits 320px (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.setViewportSize({ width: 320, height: 700 });
		await lostSignOut(page);
		await expect(page).toHaveTitle('Sign out · OPEN Pickleball');
		await expectNoAxeViolations(page, { settle: 'finite' });
		expect(await sideways(page)).toBe(0);
		await page.reload();
		await expect(still(page)).toBeVisible();
		await expectNoAxeViolations(page, { settle: 'finite' });
		expect(await sideways(page)).toBe(0);
	});
}
