import type { Page } from '@playwright/test';
import {
	BOTH_ROLES_EMAIL,
	BRACKENMOOR,
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	LARKSPUR,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	TARNWICK_CLUB,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	clientNav,
	expectNavCurrent,
	expectNoAxeViolations,
	expectNoSidewaysScroll,
	navLinks,
	openFromNav,
	signIn,
	signInWithCode
} from './helpers';

// A club's own pages (frontend#518), on a phone, against PUBLIC_API_MOCK=all. Made-up clubs, players
// and codes only. warden@example.com has two-factor on and is an admin of two clubs: Juniper Court,
// whose name is in use and which allows one organizer, and Tarnwick.

const GRANTED = 'Juniper Court Club';
const TARNWICK = 'Tarnwick Paddle Club';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const focused = (page: Page) => page.locator(':focus');
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const admins = (page: Page) => page.getByTestId('club-admin');
const organizers = (page: Page) => page.getByTestId('club-organizer');
const confirm = (page: Page) => page.getByRole('alertdialog');
const codeField = (page: Page) => page.getByLabel('Code from your app');
/** The last two-factor step is too old for an invite, a removal or a grant. */
const ageSteps = (page: Page) => page.evaluate(() => window.__openMock!.ageSteps());

test('a player creates a club from Settings by keyboard, then has Organize', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect((await navLinks(page)).getByRole('link', { name: 'Organize' })).toHaveCount(0);
	await openFromNav(page, 'Settings');
	await page.getByRole('link', { name: /^Create a club/ }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL('/clubs/new');
	await expect(heading(page, 'Create a club')).toBeVisible();
	await expectNavCurrent(page, 'Settings');
	await expectNoAxeViolations(page, { settle: 'finite' });

	// An empty name is caught before anything is sent.
	await page.getByLabel('Club name').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Club name')).toBeFocused();
	await expect(page.getByLabel('Club name')).toHaveAttribute('aria-invalid', 'true');
	await page.keyboard.type('Osier Lane Club');
	await page.keyboard.press('Tab');
	await page.keyboard.type('Tarnwick');
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(/\/clubs\/C-[A-Z0-9-]+\/manage$/);
	await expect(heading(page, 'Osier Lane Club')).toBeVisible();
	await expect(page.getByText('Turn on two-factor sign-in to manage this club.')).toBeVisible();
	await expect(link(page, 'Set up two-factor')).toBeVisible();
	await expect(button(page, 'Edit')).toHaveCount(0);
	await expectNoAxeViolations(page, { settle: 'finite' });

	await openFromNav(page, 'Organize');
	await expect(page.getByRole('link', { name: /^Osier Lane Club/ })).toBeVisible();
	// No organizer, so no Events.
	await expect(page.getByRole('heading', { name: 'Events', exact: true })).toHaveCount(0);
	await expectNoAxeViolations(page, { settle: 'finite' });
});

test('Organize has both parts for an organizer who is a club admin too', async ({ page }) => {
	await signInWithCode(page, BOTH_ROLES_EMAIL);
	await openFromNav(page, 'Organize');
	await expect(page.getByRole('heading', { name: 'Events', exact: true })).toBeVisible();
	await page.getByRole('link', { name: new RegExp(`^${GRANTED}`) }).click();
	await expect(page).toHaveURL(`/clubs/${GRANTED_CLUB}/manage`);
	await expectNavCurrent(page, 'Organize');
});

test('the message of a failed create is clear of the tab bar at 320px', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/clubs/new');
	await page.getByLabel('Club name').fill('Osier Lane Club');
	await page.evaluate(() => window.__openMock!.failNext('POST', '/api/v1/clubs', 503));
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText("the club isn't in your list");
	const message = (await focused(page).boundingBox())!;
	const bar = (await (await navLinks(page)).boundingBox())!;
	expect(message.y + message.height).toBeLessThanOrEqual(bar.y);
});

test('a name in use stays, and the city can still change', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(`/clubs/${GRANTED_CLUB}/manage`);
	await button(page, 'Edit').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Club name').fill('Osier Lane Club');
	await dialog.getByLabel('City (optional)').fill('Fernhollow');
	await button(page, 'Save').click();
	await expect(dialog.getByText("This club's name is in use on OPEN")).toBeVisible();
	await expect(focused(page)).toHaveAccessibleName('Club name');
	await expect(focused(page)).toHaveAccessibleDescription(/^This club's name is in use on OPEN/);
	await expect(dialog.getByLabel('Club name')).toHaveValue(GRANTED);
	await expect(dialog.getByLabel('City (optional)')).toHaveValue('Fernhollow');
	await expectNoAxeViolations(page, { settle: 'finite' });
	await button(page, 'Save').click();
	await expect(dialog).toHaveCount(0);
	await expect(page.getByRole('main').getByText(/^Fernhollow/)).toBeVisible();
	await expect(button(page, 'Edit')).toBeFocused();
	await expect(heading(page, GRANTED)).toBeVisible();
});

test('an admin allows an organizer with a code step, and stops one', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(`/clubs/${GRANTED_CLUB}/manage`);
	await link(page, 'Manage organizers').click();
	await expect(organizers(page)).toHaveCount(1);
	await expect(organizers(page)).toContainText(LARKSPUR);
	await expectNoAxeViolations(page, { settle: 'finite' });

	const field = page.getByRole('textbox', { name: "Organizer's OPEN Code" });
	await field.fill('G-N0NE-0000');
	await button(page, 'Allow organizer').click();
	await expect(page.getByText("We couldn't find an organizer with this code.")).toBeVisible();
	await expect(field).toBeFocused();

	// Cancel of the code prompt keeps what was typed and sends nothing.
	await ageSteps(page);
	await field.fill(BRACKENMOOR.toLowerCase());
	await page.keyboard.press('Enter');
	await expect(codeField(page)).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(codeField(page)).toHaveCount(0);
	await expect(field).toHaveValue(BRACKENMOOR.toLowerCase());
	await expect(organizers(page)).toHaveCount(1);

	await page.keyboard.press('Enter');
	await codeField(page).fill(MOCK_TOTP_CODE);
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText(`${BRACKENMOOR} can now use ${GRANTED}'s name.`);
	await expect(organizers(page)).toHaveCount(2);

	await button(page, `Stop ${LARKSPUR}`).click();
	await expect(confirm(page)).toContainText('not even in an Event that names it already');
	await expectNoAxeViolations(page, { settle: 'finite' });
	await confirm(page).getByRole('button', { name: 'Stop', exact: true }).click();
	await expect(focused(page)).toContainText(`${LARKSPUR} can't use ${GRANTED}'s name any more.`);
	await expect(organizers(page)).toHaveCount(1);
	await page.reload();
	await expect(organizers(page)).toHaveCount(1);
	await expect(organizers(page)).toContainText(BRACKENMOOR);
});

test('an admin invites, is the last who can stay, then leaves to Organize', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await page.goto(`/clubs/${TARNWICK_CLUB}/admins`);
	await expect(admins(page)).toHaveCount(2);
	await expectNoAxeViolations(page, { settle: 'finite' });
	await page.getByRole('textbox', { name: 'Email' }).fill('new.helper@example.com');
	await page.keyboard.press('Enter');
	await expect(focused(page)).toContainText(
		'If this address can be invited, an email with a link is on its way.'
	);

	// The other admin has no two-factor, so this is the last one who can manage the club.
	const leave = page.getByRole('button', { name: /^Leave,/ });
	await leave.click();
	await confirm(page).getByRole('button', { name: 'Leave', exact: true }).click();
	await expect(confirm(page)).toContainText(
		`${TARNWICK} must keep an admin with two-factor sign-in.`
	);
	await expectNoAxeViolations(page, { settle: 'finite' });
	await confirm(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(leave).toBeFocused();

	await page.evaluate(() => window.__openMock!.turnOnTwoFactor('secondadmin@example.com'));
	await leave.click();
	await confirm(page).getByRole('button', { name: 'Leave', exact: true }).click();
	await expect(page).toHaveURL('/organizer');
	await expect(page.getByText(`You're no longer an admin of ${TARNWICK}.`)).toBeVisible();
	await expect(page.getByRole('link', { name: new RegExp(`^${GRANTED}`) })).toBeVisible();
	await expect(page.getByRole('link', { name: new RegExp(`^${TARNWICK}`) })).toHaveCount(0);
});

test('an admin without two-factor gets the link to set it up and no list, and none is read once that is known', async ({
	page
}) => {
	const lists: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.startsWith('/api/v1/clubs/')) lists.push(pathname);
	});
	await signIn(page, CARETAKER_EMAIL, MOCK_PASSWORD);
	// The club's admin page shows the link only once the two-factor state is known.
	await page.goto(`/clubs/${GRANTED_CLUB}/manage`);
	await expect(link(page, 'Set up two-factor')).toBeVisible();
	const setUpInPlaceOfTheList = async (title: string) => {
		await expect(heading(page, title)).toBeVisible();
		await expect(link(page, 'Set up two-factor')).toBeVisible();
		await expect(admins(page)).toHaveCount(0);
		await expect(organizers(page)).toHaveCount(0);
	};
	await clientNav(page, `/clubs/${GRANTED_CLUB}/admins`);
	await setUpInPlaceOfTheList('Admins');
	await clientNav(page, `/clubs/${GRANTED_CLUB}/organizers`);
	await setUpInPlaceOfTheList('Organizers');
	expect(lists).toEqual([]);

	// Opened by its address, a page can ask for its list before the state is known. It is refused.
	await page.goto(`/clubs/${GRANTED_CLUB}/admins`);
	await setUpInPlaceOfTheList('Admins');
	await page.goto(`/clubs/${GRANTED_CLUB}/organizers`);
	await setUpInPlaceOfTheList('Organizers');
});

test('someone who is no admin of the club gets not found at its admin pages', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	for (const under of ['manage', 'admins', 'organizers']) {
		const path = `/clubs/${GRANTED_CLUB}/${under}`;
		await page.goto(path);
		await expect(heading(page, "We couldn't find this page")).toBeVisible();
		await expect(page).toHaveURL(path);
		await expect(page.getByText(GRANTED)).toHaveCount(0);
	}
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`the pages fit 320px with no WCAG 2.1 AA violations (${colorScheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme });
		await page.setViewportSize({ width: 320, height: 700 });
		await signInWithCode(page, WARDEN_EMAIL);
		const pages = {
			'/organizer': page.getByRole('link', { name: 'Create a club' }),
			'/clubs/new': button(page, 'Create club'),
			[`/clubs/${GRANTED_CLUB}/manage`]: button(page, 'Edit'),
			[`/clubs/${GRANTED_CLUB}/admins`]: button(page, 'Send invite'),
			[`/clubs/${GRANTED_CLUB}/organizers`]: button(page, 'Allow organizer'),
			[`/clubs/invites/${MOCK_KEYS.clubInvite}`]: button(page, 'Accept invite')
		};
		for (const [path, shown] of Object.entries(pages)) {
			await page.goto(path);
			await expect(shown).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		}
	});
}
