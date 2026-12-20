import type { Page } from '@playwright/test';
import { LINK_HANDLES, MOCK_KEYS, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// The addresses the backend emails hold a secret, such as a single-use key (frontend#651). No API
// call from a page load at one of them passes it on in a Referer. Against PUBLIC_API_MOCK=all, with
// made-up keys only.

const EXPORT = `/account/export/${MOCK_KEYS.dataExport}`;
const ORGANIZER_INVITE = `/organizer/invites/${MOCK_KEYS.organizerInvite}`;
const CLUB_INVITE = `/clubs/invites/${MOCK_KEYS.clubInvite}`;
const CONSENT = `/link/consent?request=${LINK_HANDLES.platform}`;
const withNext = (path: string, next: string) => `${path}?next=${encodeURIComponent(next)}`;

const SESSION = '/_allauth/browser/v1/auth/session';

type Call = { method: string; path: string; referer: string };

/** Every call to the API from now on, with its Referer. Empty when it has none. */
function watch(page: Page) {
	const calls: Call[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (!/^\/(api|_allauth)\//.test(pathname)) return;
		const { referer = '' } = request.headers();
		calls.push({ method: request.method(), path: pathname, referer });
	});
	return calls;
}

const title = (page: Page, name: string) =>
	page.getByRole('heading', { level: 1, name, exact: true });

/** The page is on screen, the session was read, and no call is still to come. */
async function loaded(page: Page, calls: Call[], heading: string) {
	await expect(title(page, heading)).toBeVisible();
	await expect.poll(() => calls.map(({ path }) => path)).toContain(SESSION);
	await page.waitForLoadState('networkidle');
}

type Row = {
	address: string;
	secret: string;
	signedIn: boolean;
	heading: string;
	/** What the player does next on the page, which sends a POST. */
	then?: (page: Page) => Promise<void>;
};

const ROWS: Record<string, Row> = {
	// Opening it sends the key, so its POST is one of the calls of the load.
	'the verify link': {
		address: `/account/verify-email/${MOCK_KEYS.verifyEmail}`,
		secret: MOCK_KEYS.verifyEmail,
		signedIn: false,
		heading: 'Email verified'
	},
	'the reset link': {
		address: `/account/password/reset/key/${MOCK_KEYS.resetPassword}`,
		secret: MOCK_KEYS.resetPassword,
		signedIn: false,
		heading: 'Choose a new password',
		then: async (page) => {
			await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
			await page.getByRole('button', { name: 'Save new password' }).click();
			await expect(title(page, 'Password changed')).toBeVisible();
		}
	},
	'the data export link, signed in': {
		address: EXPORT,
		secret: MOCK_KEYS.dataExport,
		signedIn: true,
		heading: 'Download your data',
		then: async (page) => {
			// Nobody asked for an export here, so the mock refuses the key. The call is the same.
			await page.getByRole('button', { name: 'Download your data' }).click();
			await expect(title(page, "This link doesn't work anymore")).toBeVisible();
		}
	},
	'the data export link, signed out': {
		address: EXPORT,
		secret: MOCK_KEYS.dataExport,
		signedIn: false,
		heading: 'Sign in'
	},
	'sign in with the data export link in next': {
		address: withNext('/account/login', EXPORT),
		secret: MOCK_KEYS.dataExport,
		signedIn: false,
		heading: 'Sign in'
	},
	'an organizer invite, signed in': {
		address: ORGANIZER_INVITE,
		secret: MOCK_KEYS.organizerInvite,
		signedIn: true,
		heading: 'Organizer invite'
	},
	'an organizer invite, signed out': {
		address: ORGANIZER_INVITE,
		secret: MOCK_KEYS.organizerInvite,
		signedIn: false,
		heading: 'Sign in'
	},
	'a club invite, signed in': {
		address: CLUB_INVITE,
		secret: MOCK_KEYS.clubInvite,
		signedIn: true,
		heading: 'Club invite'
	},
	'a club invite, signed out': {
		address: CLUB_INVITE,
		secret: MOCK_KEYS.clubInvite,
		signedIn: false,
		heading: 'Sign in'
	},
	'sign out with a club invite in next, signed in': {
		address: withNext('/account/sign-out', CLUB_INVITE),
		secret: MOCK_KEYS.clubInvite,
		signedIn: true,
		heading: 'Sign out'
	},
	'a link request, signed in': {
		address: CONSENT,
		secret: LINK_HANDLES.platform,
		signedIn: true,
		heading: 'Link your account'
	},
	'a link request, signed out': {
		address: CONSENT,
		secret: LINK_HANDLES.platform,
		signedIn: false,
		heading: 'Sign in'
	}
};

for (const [name, { address, secret, signedIn, heading, then }] of Object.entries(ROWS)) {
	test(`no API call passes on the address: ${name}`, async ({ page }) => {
		if (signedIn) await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		const calls = watch(page);
		await page.goto(address);
		await loaded(page, calls, heading);
		if (then) {
			await then(page);
			expect(calls.map(({ method }) => method)).toContain('POST');
		}
		expect(calls.filter(({ referer }) => referer.includes(secret))).toEqual([]);
	});
}

test('a page with no secret in its address still sends its Referer', async ({ page }) => {
	const calls = watch(page);
	await page.goto('/account/login');
	await loaded(page, calls, 'Sign in');
	expect(new Set(calls.map(({ referer }) => new URL(referer).pathname))).toEqual(
		new Set(['/account/login'])
	);
});
