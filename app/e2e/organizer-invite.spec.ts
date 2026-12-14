import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { fillSignup, openFromNav, signIn, submitSignIn } from './helpers';

// The page an organizer's invite email links to (frontend#517), on a phone, against
// PUBLIC_API_MOCK=all. Made-up organizers, players, addresses and keys only. The made-up invite is
// for player@example.com, as a match manager of the verified Brackenmoor Ladder.

const KEY = MOCK_KEYS.organizerInvite;
const INVITE = `/organizer/invites/${KEY}`;
const NEXT = `?next=${encodeURIComponent(INVITE)}`;
const ORG = 'Brackenmoor Ladder';
const JOINED = `You are now a match manager of ${ORG}.`;
const REFUSED = "This invite can't be accepted.";
const ACCEPT = '/api/v1/organizer/invites/accept';

const accept = (page: Page) => page.getByRole('button', { name: 'Accept invite' });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const focused = (page: Page) => page.locator(':focus');

/** The entries of this tab, other than the one on screen, that hold the key. */
const left = (page: Page, key = KEY) =>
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
	}, key);

/**
 * The accepts sent, and the Referers of every request but those for the app's own files, which the
 * page's address went to anyway.
 */
function watch(page: Page) {
	const accepts: string[] = [];
	const referers: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === ACCEPT) accepts.push(request.method());
		const url = new URL(request.url());
		const ownFile =
			url.port === new URL(page.url()).port && !/^\/(api|_allauth)\//.test(url.pathname);
		const { referer } = request.headers();
		if (!ownFile && referer) referers.push(referer);
	});
	return { accepts, referers };
}

async function scan(page: Page) {
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

test('a signed-out player signs in, accepts by keyboard, and leaves no key behind', async ({
	page
}) => {
	const { accepts, referers } = watch(page);
	await page.goto(INVITE);
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(INVITE);
	await expect(page).toHaveTitle('Organizer invite · OPEN Pickleball');
	await expect(page.getByText(VERIFIED_EMAIL)).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await scan(page);
	// Opening it accepts nothing.
	expect(accepts).toEqual([]);

	await accept(page).focus();
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText(JOINED);
	await expect(page.getByText('You wait for a while before')).toBeVisible();
	await expect(link(page, 'Set up two-factor')).toBeVisible();
	await scan(page);
	expect(accepts).toEqual(['POST']);

	await link(page, 'Go to Events').click();
	await expect(page).toHaveURL('/organizer');
	await expect(link(page, `Platforms for ${ORG}`)).toBeVisible();
	await openFromNav(page, 'Events');
	expect(await left(page)).toEqual([]);

	// Nothing on the device has it, and no request named it.
	expect(
		await page.evaluate(async (secret) => {
			const stores = [localStorage, sessionStorage].map((s) => JSON.stringify({ ...s }));
			// The mock backend keeps its own state, with its invites, in this tab.
			const own = stores.filter((s) => !s.includes('organizerInvites'));
			const urls: string[] = [];
			for (const name of await caches.keys()) {
				for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
			}
			return [...own, document.cookie, ...urls].filter((value) => value.includes(secret));
		}, KEY)
	).toEqual([]);
	expect(referers.filter((referer) => referer.includes(KEY))).toEqual([]);
});

test('the wrong account is refused, signs out, and the right one accepts', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(INVITE);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(REFUSED);
	await scan(page);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	expect(await left(page)).toEqual([]);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(INVITE);
	await accept(page).click();
	await expect(focused(page)).toContainText(JOINED);

	// The key works once.
	await page.goto(INVITE);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(REFUSED);
});

test('a new player signs up on the way, verifies, and opens the invite', async ({ page }) => {
	const email = 'new.helper@example.com';
	// The invite is sent first, by the admin.
	await page.goto('/account/login');
	await submitSignIn(page, CAPTAIN_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/$/);
	await page.goto(`/organizer/members/${MALLOWFEN}`);
	await page.getByRole('textbox', { name: 'Email' }).fill(email);
	await page.getByRole('button', { name: 'Send invite' }).click();
	await expect(focused(page)).toContainText('If this address can be invited');
	const keyOf = (kind: string) =>
		page.evaluate(
			([to, wanted]) =>
				window.__openMock!.mail().findLast((sent) => sent.to === to && sent.kind === wanted)?.key,
			[email, kind]
		);
	const key = (await keyOf('organizer_invite')) as string;
	const invite = `/organizer/invites/${key}`;
	const next = `?next=${encodeURIComponent(invite)}`;

	// The admin opens it by mistake and signs out.
	await page.goto(invite);
	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL(`/account/login${next}`);

	await link(page, 'Create account').click();
	await expect(page).toHaveURL(`/account/signup${next}`);
	await fillSignup(page, email, 'a-long-made-up-password');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByText('you can open it again from its email')).toBeVisible();
	await scan(page);
	await link(page, 'Go to sign in').click();
	await expect(page).toHaveURL(`/account/login${next}`);
	await expect(page.getByText('you can open it again from its email')).toBeVisible();
	expect(await left(page, key)).toEqual([]);

	// The email's link opens elsewhere, as it would from a mail app.
	const verify = await page.evaluate(
		(to) =>
			window
				.__openMock!.mail()
				.findLast((sent) => sent.to === to && sent.kind !== 'organizer_invite')?.key,
		email
	);
	await page.goto(`/account/verify-email/${verify}`);
	await expect(link(page, 'Sign in')).toBeVisible();
	await page.goto(invite);
	await submitSignIn(page, email, 'a-long-made-up-password');
	await expect(page).toHaveURL(invite);
	await accept(page).click();
	await expect(focused(page)).toContainText(
		'You are now a match manager of Mallowfen Paddle Crew.'
	);
	await expect(
		page.getByText('No match counts for Mallowfen Paddle Crew until OPEN verifies it.')
	).toBeVisible();
});

test('a signed-in player who opens Sign in with an invite goes to the invite', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/account/login${NEXT}`);
	await expect(page).toHaveURL(INVITE);
	await expect(accept(page)).toBeVisible();
});

test('a failure says so and can be tried again, but never tries by itself', async ({
	page,
	context
}) => {
	const { accepts } = watch(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(INVITE);
	await expect(accept(page)).toBeVisible();
	await context.setOffline(true);
	await accept(page).click();
	await expect(page.getByRole('alert')).toBeVisible();
	await scan(page);
	// With no connection it can't even ask who is signed in, so the invite stays here.
	expect(accepts).toEqual([]);
	await context.setOffline(false);
	await page.evaluate((path) => window.__openMock!.failNext('POST', path, 503), ACCEPT);
	await accept(page).click();
	await expect(page.getByRole('alert')).toContainText(/went wrong|try again/i);
	expect(accepts).toHaveLength(1);
	await accept(page).click();
	await expect(focused(page)).toContainText(JOINED);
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

test('fits 320px', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(INVITE);
	const sideways = () =>
		page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
	await expect(accept(page)).toBeVisible();
	expect(await sideways()).toBe(0);
	await accept(page).click();
	await expect(focused(page)).toContainText(JOINED);
	expect(await sideways()).toBe(0);
});
